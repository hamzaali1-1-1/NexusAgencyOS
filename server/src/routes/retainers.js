import { Router } from 'express';
import {
  listRetainers,
  createRetainer,
  getUsage,
} from '../controllers/retainerController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('admin', 'member', 'client'), listRetainers);
router.post('/', requireRole('admin'), createRetainer);
router.get('/usage/:clientId', requireRole('admin', 'member', 'client'), getUsage);

export default router;
