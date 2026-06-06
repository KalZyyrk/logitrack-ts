import { listen } from 'soap';
import type { FastifyInstance } from 'fastify';
import fs from 'fs';
import path from 'path';
import { drivers } from '../state.js';

export function initSoapService (fastify: FastifyInstance) {
  const wsdlPath = path.join(__dirname, '../wsdl/tracking.wsdl');
  const xml = fs.readFileSync(wsdlPath, 'utf-8');

  const soapService = {
    Tracking_Service: {
      Tracking_Port: {
        GetDriverStatus: function (args: { driverId: string }) {
          const driver = drivers.get(args.driverId);
          return { status: driver ? 'ACTIVE' : 'NOT_FOUND' };
        }
      }
    }
  };

  fastify.ready(() => {
    listen(fastify.server, '/soap', soapService, xml, () => {
      console.log('Service SOAP (WSDL) greffé sur http://localhost:3000/soap?wsdl');
    });
  });
}
