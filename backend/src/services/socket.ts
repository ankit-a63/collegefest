import { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function setSocketIO(io: SocketIOServer): void {
  ioInstance = io;
}

export function emitEvent(eventName: string, payload: unknown): void {
  if (ioInstance) {
    ioInstance.emit(eventName, payload);
  }
}
