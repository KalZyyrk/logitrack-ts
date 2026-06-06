import SchemaBuilder from '@pothos/core';
import { createYoga } from 'graphql-yoga';
import type { Driver, Delivery } from '../types.js';
import { deliveries, drivers } from '../state.js';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const builder = new SchemaBuilder<{
  Objects: {
    Driver: Driver;
    Delivery: Delivery;
  };
}>({});

builder.objectType('Delivery', {
  fields: (t) => ({
    id: t.exposeString('id'),
    packageId: t.exposeString('packageId'),
    status: t.exposeString('status'),
    driverId: t.exposeString('driverId', { nullable: true })
  })
});

builder.objectType('Driver', {
  fields: (t) => ({
    id: t.exposeString('id'),
    name: t.exposeString('name'),
    deliveries: t.field({
      type: ['Delivery'],
      resolve: (driver) => {
        return Array.from(deliveries.values()).filter(d => d.driverId === driver.id);
      },
    }),
  }),
});

builder.queryType({
  fields: (t) => ({
    driver: t.field({
      type: 'Driver',
      nullable: true,
      args: { id: t.arg.string({ required: true }) },
      resolve: (_root, args) => drivers.get(args.id),
    }),
    allDeliveries: t.field({
      type: ['Delivery'],
      resolve: () => Array.from(deliveries.values())
    }),
  }),
});

export async function graphqlRoutes (fastify: FastifyInstance) {
  const yoga = createYoga({
    schema: builder.toSchema(),
    logging: fastify.log,
    graphqlEndpoint: '/graphql'
  });

  fastify.route({
    url: '/graphql',
    method: ['GET', 'POST'],
    handler: async (req: FastifyRequest, reply: FastifyReply) => {
      const requestUrl = `${req.protocol}://${req.hostname}${req.url}`;

      const webRequest = new Request(requestUrl, {
        method: req.method,
        headers: req.headers as HeadersInit,
        body: req.method === 'POST' ? JSON.stringify(req.body) : null
      });

      const response = await yoga.handleRequest(webRequest, {
        fastifyRequest: req,
        fastifyReply: reply
      } as any);

      response.headers.forEach((value, key) => {
        reply.header(key, value);
      });

      reply.status(response.status);
      const responseBody = await response.text();
      reply.send(responseBody);
    }
  });
}
