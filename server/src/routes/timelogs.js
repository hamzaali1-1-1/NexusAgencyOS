import { Router } from 'express';
import {
  listTimeLogs,
  createTimeLog,
  updateTimeLog,
  deleteTimeLog,
} from '../controllers/timeLogController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('admin', 'member', 'client'), listTimeLogs);
router.post('/', requireRole('admin', 'member'), createTimeLog);
router.put('/:id', requireRole('admin', 'member'), updateTimeLog);
router.delete('/:id', requireRole('admin', 'member'), deleteTimeLog);

export default router;
