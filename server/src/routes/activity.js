import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { listActivity, listNotifications, markNotificationRead } from '../controllers/activityController.js';

const router = Router();
router.use(authenticate);
router.get('/notifications', listNotifications);
router.patch('/notifications/:id/read', markNotificationRead);
router.get('/activity', requireRole('admin', 'member', 'client'), listActivity);
export default router;
