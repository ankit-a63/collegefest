import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';
import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import activationRoutes from './routes/activation.js';
import studentRoutes from './routes/student.js';
import eventRoutes from './routes/events.js';
import foodRoutes from './routes/food.js';
import entryRoutes from './routes/entry.js';
import adminRoutes from './routes/admin.js';
import communityRoutes from './routes/community.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: env.clientUrl === '*' ? true : [env.clientUrl, 'http://127.0.0.1:5173', 'http://localhost:5173'],
      credentials: true
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', apiLimiter);

  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/activation', activationRoutes);
  app.use('/api/student', studentRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/food', foodRoutes);
  app.use('/api/entry', entryRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/community', communityRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(errorHandler);
  return app;
}
