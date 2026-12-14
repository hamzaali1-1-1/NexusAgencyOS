import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { createTask, listTasks, updateTask } from '../controllers/taskController.js';

const router = Router();
router.use(authenticate);
router.get('/', requireRole('admin', 'member', 'client'), listTasks);
router.post('/', requireRole('admin'), createTask);
router.patch('/:id', requireRole('admin', 'member', 'client'), updateTask);
export default router;
