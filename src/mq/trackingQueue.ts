import { Job, Queue, Worker } from 'bullmq';
import { trackEmitter } from '../state.js';

const REDIS_OPTIONS = { connection: { host: 'localhost', port: 6379 } };

export const trackingQueue = new Queue('driver-locations', REDIS_OPTIONS);

interface LocationJobData {
  driverId: string;
  lat: number;
  lng: number;
}

export function startMqWorker () {
  const worker = new Worker(
    'driver-locations',
    async (job: Job<LocationJobData>) => {
      const { driverId, lat, lng } = job.data;

      await new Promise((resolve) => setTimeout(resolve, 50));

      trackEmitter.emit('driver-moved', { driverId, lat, lng });
    },
    REDIS_OPTIONS
  );

  worker.on('completed', (job) => {
    console.log(`[MQ Worker] Job ${job.id} traité avec succès`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[MQ Worker] Échec du Job ${job?.id}:`, err);
  });
}
