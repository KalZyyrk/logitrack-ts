import type { FastifyInstance } from 'fastify';
import type { OpenAPIV3 } from 'openapi-types';
import { readFileSync } from 'fs';
import type { Location } from '../types.js';
import { drivers } from '../state.js';
import { sendWebhookNotification } from '../services/webhook.js';
import { trackingQueue } from '../mq/trackingQueue.js';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import { join } from 'path';
import { YAML } from 'bun';

export async function restRoutes (fastify: FastifyInstance) {
  fastify.post<{ Params: { id: string }; Body: Location }>(
    '/drivers/:id/location',
    async (req, rep) => {
      const { id } = req.params;
      const { lat, lng } = req.body;

      const driver = drivers.get(id) || { id, name: `Driver-${id}` };
      driver.currentLocation = { lat, lng };
      drivers.set(id, driver);

      await trackingQueue.add('update-position',
        {
          driverId: id,
          lat,
          lng
        }, {
          removeOnComplete: true,
          attempts: 3
        }
      );
      return { success: true, message: 'Position acceptée et mise en file.' };
    }
  );

  fastify.post<{ Params: { id: string } }>(
    '/deliveries/:id/complete',
    async (request, reply) => {
      const { id } = request.params;

      const deliveryData = {
        deliveryId: id,
        status: 'DELIVERED',
        completedAt: new Date().toISOString()
      };

      sendWebhookNotification('delivery.completed', deliveryData);
      return { success: true, message: 'Statut mis à jour, notification en cours.' };
    }
  );

  const openapiDoc = YAML.parse(
    readFileSync(join(__dirname, '../../docs/openapi.yaml'), 'utf8')
  ) as OpenAPIV3.Document;

  await fastify.register(fastifySwagger, {
    mode: 'static',
    specification: {
      document: openapiDoc
    },
  });

  await fastify.register(fastifySwaggerUi, {
    routePrefix: '/docs',  // UI at /docs, raw spec at /docs/yaml or /docs/json
  });

  // fastify.get('/docs/yaml', async (request, reply) => {
  //   return reply
  //     .header('Content-Type', 'text/yaml')
  //     .send(yamlContent);
  // });

  // fastify.get('/docs/json', async (request, reply) => {
  //   return reply
  //     .header('Content-Type', 'application/json')
  //     .send(jsonContent);
  // });
}
