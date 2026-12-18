import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const url = import.meta.env.VITE_SOCKET_URL || '/';
    socket = io(url, {
      transports: ['websocket', 'polling'],
      autoConnect: true
    });
  }
  return socket;
}
