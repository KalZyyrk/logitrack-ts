import { EventEmitter } from 'events';

import type { Delivery, Driver } from './types.js';

export const drivers = new Map<string, Driver>([
  ['driver-1', { id: 'driver-1', name: 'Alexandre' }],
  ['driver-2', { id: 'driver-2', name: 'Chloé' }]
]);
export const deliveries = new Map<string, Delivery>([
  ['deliv-101', { id: 'deliv-101', packageId: 'PKG-AAA', status: 'EN_ROUTE', driverId: 'driver-1' }],
  ['deliv-102', { id: 'deliv-102', packageId: 'PKG-BBB', status: 'PENDING', driverId: 'driver-1' }],
  ['deliv-103', { id: 'deliv-103', packageId: 'PKG-CCC', status: 'DELIVERED', driverId: 'driver-2' }]
]);

export const trackEmitter = new EventEmitter();

export const WEBHOOK_CONFIG = {
  url: 'http://localhost:3001/webhook-receiver',
  secret: 'super_secret_key_12345'
};
