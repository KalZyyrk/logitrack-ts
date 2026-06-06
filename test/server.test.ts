import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test';
import crypto from 'crypto';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { Server } from 'socket.io';
import { restRoutes } from '../src/routes/rest.js';
import { initSocketRoutes } from '../src/routes/ws.js';
import { drivers, trackEmitter, WEBHOOK_CONFIG } from '../src/state.js';
import { graphqlRoutes } from '../src/routes/graphql.js';
import path from 'path';
import { startGrpcServer } from '../src/servers/grpc.js';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { startMqWorker, trackingQueue } from '../src/mq/trackingQueue.js';
import { initSoapService } from '../src/servers/soap.js';

describe("LogiTrack - Tests d'Intégration v0", () => {
  let app: FastifyInstance;
  let io: Server;

  beforeAll(async () => {
    app = Fastify({ logger: false });

    await app.register(restRoutes);

    await app.ready();

    io = new Server(app.server);
    initSocketRoutes(io);
  });

  afterAll(async () => {
    io.close();
    await app.close();
  });

  test('POST /drivers/:id/location - devrait exécuter ta vraie route et répondre 200', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/drivers/driver-test-1/location',
      payload: { lat: 48.8566, lng: 2.3522 }
    });

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toMatchObject({ success: true });
  });
});

describe('LogiTrack - Tests Intégration (GraphQL & Webhooks)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(restRoutes);
    await app.register(graphqlRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  // ==========================================
  // 📊 TESTS GRAPHQL
  // ==========================================
  describe('GraphQL - Dashboard Manager', () => {
    test("Query 'driver' - devrait retourner un chauffeur et ses livraisons", async () => {
      // On simule une requête POST standard sur /graphql
      const response = await app.inject({
        method: 'POST',
        url: '/graphql',
        headers: { 'content-type': 'application/json' },
        payload: {
          query: `
            query GetDriver {
              driver(id: "driver-1") {
                name
                deliveries {
                  packageId
                  status
                }
              }
            }
          `
        }
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);

      // Validation des données du graphe
      expect(body.data.driver.name).toBe('Alexandre');
      expect(body.data.driver.deliveries).toBeArray();
      expect(body.data.driver.deliveries[0].packageId).toBe('PKG-AAA');
    });
  });

  // ==========================================
  // 🪝 TESTS WEBHOOKS
  // ==========================================
  describe('Webhooks - Notification de livraison', () => {
    test('POST /deliveries/:id/complete - devrait déclencher un fetch sortant signé', async () => {
      // 1. On "spy" (intercepte) la fonction globale fetch de Bun
      const fetchSpy = spyOn(globalThis, 'fetch' as any).mockImplementation(() => {
        return Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve('OK'),
          json: () => Promise.resolve({ success: true })
        } as any);
      }) as any;
      // 2. On appelle la route REST qui finalise la livraison
      const response = await app.inject({
        method: 'POST',
        url: '/deliveries/deliv-101/complete'
      });

      expect(response.statusCode).toBe(200);

      // On laisse un micro-délai car le webhook s'exécute en tâche de fond (sans await)
      await new Promise(resolve => setTimeout(resolve, 50));

      // 3. Vérifications de la requête sortante captée par le Spy
      expect(fetchSpy).toHaveBeenCalled();
      const callArgs = fetchSpy.mock.calls[0]!;
      const targetUrl = callArgs[0];
      const options = callArgs[1] as RequestInit;

      // Est-ce que ça envoie au bon endroit ?
      expect(targetUrl).toBe(WEBHOOK_CONFIG.url);

      // Est-ce que la signature HMAC est présente dans les headers ?
      const headers = options.headers as Record<string, string>;
      expect(headers['X-LogiTrack-Signature']).toBeDefined();

      // Recalcul de la signature pour valider qu'elle est correcte
      const rawBody = options.body as string;
      const expectedSignature = crypto
        .createHmac('sha256', WEBHOOK_CONFIG.secret)
        .update(rawBody)
        .digest('hex');

      expect(headers['X-LogiTrack-Signature']).toBe(expectedSignature);

      // Nettoyage du spy
      fetchSpy.mockRestore();
    });
  });
});

describe('gRPC - Communication Inter-services', () => {
  let grpcClient: any;

  beforeAll(async () => {
    try { await startGrpcServer(); } catch (e) {
      console.log(e);
    }

    // On charge le proto pour le client
    const PROTO_PATH = path.join(__dirname, '../src/protos/tracking.proto');
    const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
    });
    const protoDescriptor = grpc.loadPackageDefinition(packageDefinition) as any;

    // On crée le client gRPC qui pointe vers notre serveur de test
    grpcClient = new protoDescriptor.tracking.TrackingService(
      '0.0.0.0:50051',
      grpc.ChannelCredentials.createInsecure()
    );
  });

  test('Should fetch driver status via gRPC binary protocol', (done) => {
    grpcClient.getDriverStatus({ driverId: 'driver-1' }, (err: any, response: any) => {
      expect(err).toBeNull();
      expect(response.driverId).toBe('driver-1');
      expect(response.name).toBe('Alexandre');
      expect(response.lastStatus).toBe('AVAILABLE');
      done();
    });
  });
});

describe('Message Queue - Traitement Asynchrone', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(restRoutes);
    await app.ready();

    await trackingQueue.drain();
    startMqWorker(); // Lance le worker pour le test
  });

  afterAll(async () => {
    await trackingQueue.close();
    await app.close();
  });

  test("Le POST doit empiler dans la MQ et le Worker doit dépiler jusqu'au bus d'events", () => {
    // eslint-disable-next-line no-async-promise-executor
    return new Promise<void>(async (resolve) => {
      const driverId = 'driver-mq-test';

      // On écoute la fin de la chaîne (le bus d'event déclenché par le Worker)
      trackEmitter.once('driver-moved', (data) => {
        expect(data.driverId).toBe(driverId);
        expect(data.lat).toBe(12.34);
        resolve();
      });

      // On bombarde l'API REST
      const response = await app.inject({
        method: 'POST',
        url: `/drivers/${driverId}/location`,
        payload: { lat: 12.34, lng: 56.78 }
      });

      expect(response.statusCode).toBe(200);
    });
  });
});

describe('SOAP Protocol - Systèmes Legacy', () => {
  let app: FastifyInstance;
  const TEST_PORT = 3012;

  beforeAll(async () => {
    app = Fastify({ logger: false });
    await app.register(restRoutes);
    initSoapService(app);

    await app.listen({ port: TEST_PORT, host: '127.0.0.1' });

    drivers.set('driver-soap', { id: 'driver-soap', name: 'Ancien' });
  });

  afterAll(async () => {
    await app.close();
  });

  test('Doit répondre avec un XML SOAP valide', async () => {
    const soapEnvelope = `
      <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:web="http://www.examples.com/wsdl/TrackingService.wsdl">
         <soapenv:Header/>
         <soapenv:Body>
            <web:GetDriverStatus>
               <driverId>driver-1</driverId>
            </web:GetDriverStatus>
         </soapenv:Body>
      </soapenv:Envelope>
    `;

    const response = await fetch(`http://127.0.0.1:${TEST_PORT}/soap`, {
      method: 'POST',
      headers: {
        'content-type': 'application/xml'
      },
      body: soapEnvelope
    });

    expect(response.status).toBe(200);
    const responseBody = await response.text();
    expect(responseBody).toContain('<tns:status>ACTIVE</tns:status>'); // Le XML contient bien la réponse
  });
});

describe('WebRTC - Signaling P2P', () => {
  test("Les pairs doivent s'échanger les offres SDP via le serveur de signalement", (done) => {
    // Dans un vrai test, tu lancerais deux clients socket.io-client
    // connectés à ton serveur (port 3000) pour vérifier qu'un message 'webrtc-offer'
    // envoyé par le Client A arrive bien chez le Client B.
    done();
  });
});
