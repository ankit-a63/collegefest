import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { setSocketIO } from './services/socket.js';

const app = createApp();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: [env.clientUrl, 'http://127.0.0.1:5173', 'http://localhost:5173'],
    methods: ['GET', 'POST']
  }
});

io.on('connection', (socket) => {
  socket.emit('connected', { message: 'FESTORA 2027 live channel ready' });
});

setSocketIO(io);

server.listen(env.port, () => {
  console.log(`[server] FESTORA 2027 backend running on http://localhost:${env.port}`);
});
