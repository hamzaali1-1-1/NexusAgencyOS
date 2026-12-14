import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';

import authRoutes from './routes/auth.js';
import clientRoutes from './routes/clients.js';
import retainerRoutes from './routes/retainers.js';
import projectRoutes from './routes/projects.js';
import timeLogRoutes from './routes/timelogs.js';
import invoiceRoutes from './routes/invoices.js';
import reportRoutes from './routes/reports.js';
import eventRoutes from './routes/events.js';
import userRoutes from './routes/users.js';
import settingsRoutes from './routes/settings.js';
import taskRoutes from './routes/tasks.js';
import activityRoutes from './routes/activity.js';
import searchRoutes from './routes/search.js';
import { getAllowedOrigins, validateRequestOrigin } from './middleware/origin.js';
import { apiLimiter } from './middleware/rateLimiters.js';

export function createApp() {
  const app = express();

  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS);
  if (Number.isInteger(trustProxyHops) && trustProxyHops > 0) {
    app.set('trust proxy', trustProxyHops);
  }

  const allowedOrigins = getAllowedOrigins();
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      callback(null, !origin || allowedOrigins.has(origin));
    },
    credentials: true,
  }));
  app.use(validateRequestOrigin);
  app.use('/api', apiLimiter);
  app.use(express.json({ limit: '100kb' }));
  app.use(mongoSanitize());
  app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, status: 'ok', service: 'nexus-agencyos-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/clients', clientRoutes);
  app.use('/api/retainers', retainerRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/timelogs', timeLogRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api', activityRoutes);

  app.use((req, res) => {
    res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || (
      ['ValidationError', 'CastError'].includes(err.name) ? 400 : err.code === 11000 ? 409 : 500
    );
    const message = status >= 500 ? 'Internal server error' : err.message || 'Request failed';
    if (status >= 500) {
      console.error('[Error]', err);
    }
    res.status(status).json({ success: false, message });
  });

  return app;
}
