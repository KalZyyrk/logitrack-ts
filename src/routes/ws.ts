import { Server } from 'socket.io';
import { trackEmitter } from '../state.js';

export function initSocketRoutes (io: Server) {
  io.on('connection', (socket) => {
    console.log(`[Socket.io] Client connecté : ${socket.id}`);

    socket.on('webrtc-offer', (data: { targetId: string, sdp: any }) => {
      io.to(data.targetId).emit('webrtc-offer', { senderId: socket.id, sdp: data.sdp });
    });

    socket.on('webrtc-answer', (data: { targetId: string, sdp: any }) => {
      io.to(data.targetId).emit('webrtc-answer', { senderId: socket.id, sdp: data.sdp });
    });

    socket.on('webrtc-ice-candidate', (data: { targetId: string, candidate: any }) => {
      io.to(data.targetId).emit('webrtc-ice-candidate', { senderId: socket.id, candidate: data.candidate });
    });

    socket.on('join_track', (data) => {
      const { driverId } = JSON.parse(data);
      console.log(`[Socket.io] Client ${socket.id} écoute le chauffeur : ${driverId}`);

      socket.join(`room-${driverId}`);
    });

    socket.on('disconnect', () => {
      console.log(`[Socket.io] Client déconnecté : ${socket.id}`);
    });
  });

  trackEmitter.on('driver-moved', (data: { driverId: string; lat: number; lng: number }) => {
    io.to(`room-${data.driverId}`).emit('location_update', data);
  });
}
