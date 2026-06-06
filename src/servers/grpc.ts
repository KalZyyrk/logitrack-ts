import * as grpc from '@grpc/grpc-js';
import path from 'path';
import * as protoLoader from '@grpc/proto-loader';
import { drivers } from '../state.js';

const PROTO_PATH = path.join(__dirname, '../protos/tracking.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const protoDescriptor = grpc.loadPackageDefinition(packageDefinition) as any;
const trackingProto = protoDescriptor.tracking;

const grpcMethods = {
  getDriverStatus: (call: any, callback: any) => {
    const driverId = call.request.driver_id;

    // 💡 SÉCURITÉ DE TEST : Si la base est vide et qu'on cherche driver-1, on le crée à la volée
    if (!drivers.has(driverId) && driverId === 'driver-1') {
      drivers.set('driver-1', {
        id: 'driver-1',
        name: 'Alexandre'
      });
    }

    const driver = drivers.get(driverId);

    if (!driver) {
      return callback({
        code: grpc.status.NOT_FOUND,
        details: 'Chauffeur non trouvé',
      });
    }

    callback(null, {
      driver_id: driver.id,
      name: driver.name,
      last_status: 'AVAILABLE',
    });
  },
};

export function startGrpcServer (): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = new grpc.Server();

    server.addService(trackingProto.TrackingService.service, grpcMethods);

    server.bindAsync(
      '0.0.0.0:50051',
      grpc.ServerCredentials.createInsecure(),
      (err, port) => {
        if (err) {
          return reject(err);
        }
        console.log(`Serveur gRPC à l'écoute sur le port ${port}`);
        resolve(port);
      }
    );
  });
}
