import Fastify from 'fastify';
import { restRoutes } from './routes/rest.js';
import { initSocketRoutes } from './routes/ws.js';
import { Server } from 'socket.io';
import { graphqlRoutes } from './routes/graphql.js';
import { startGrpcServer } from './servers/grpc.js';
import { initSoapService } from './servers/soap.js';

const fastify = Fastify({ logger: true });

async function start () {
  await fastify.register(restRoutes);
  await fastify.register(graphqlRoutes);

  try {
    await fastify.listen({ port: 3000 });
    console.log('Serveur LogiTrack (v0) prêt sur http://localhost:3000');

    const io = new Server(fastify.server, {
      cors: { origin: '*' }
    });

    initSocketRoutes(io);

    initSoapService(fastify);

    await startGrpcServer();

    fastify.log.info('LogiTrack multi-protocole total (REST, WS, GraphQL, gRPC) prêt !');
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

start();
