import { io } from 'socket.io-client';

const DRIVER_ID = 'livreur-77';

const socket = io('http://localhost:3000');

socket.on('connect', () => {
  console.log('🟢 [Client] Connecté au serveur Socket.io');

  socket.emit('join_track', { driverId: DRIVER_ID });
});

socket.on('location_update', (data) => {
  console.log('🎯 [Client] Position reçue en temps réel :', data);

  socket.disconnect();
  process.exit(0);
});

setTimeout(async () => {
  console.log("🚗 [Chauffeur] Envoi d'une nouvelle position via REST...");

  const response = await fetch(`http://localhost:3000/drivers/${DRIVER_ID}/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat: 45.7640, lng: 4.8357 }), // Coordonnées de Lyon
  });

  const result = await response.json();
  console.log('📥 [REST Response] :', result);
}, 1000);
