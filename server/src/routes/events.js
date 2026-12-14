import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getRecentEventsForUser,
  isEventVisibleToUser,
  subscribeRealtime,
} from '../services/realtime.js';

const router = Router();

router.use(authenticate);

router.get('/recent', (req, res) => {
  const events = getRecentEventsForUser(req.user);
  res.json({ success: true, events });
});

router.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendPayload = (eventName, data) => {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  sendPayload('connected', {
    status: 'live',
    timestamp: new Date().toISOString(),
    recentEvents: getRecentEventsForUser(req.user).slice(0, 12),
  });

  const unsubscribe = subscribeRealtime((event) => {
    if (!isEventVisibleToUser(event, req.user)) return;
    sendPayload('update', event);
  });

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

export default router;
