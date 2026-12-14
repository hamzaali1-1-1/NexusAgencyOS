import { Router } from 'express';
import { getSummary, getHoursByClient } from '../controllers/reportController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);

router.get('/summary', requireRole('admin', 'member', 'client'), getSummary);
router.get('/hours-by-client', requireRole('admin', 'member', 'client'), getHoursByClient);

export default router;
