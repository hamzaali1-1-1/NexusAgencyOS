import { Router } from 'express';
import {
  listProjects,
  createProject,
  updateProjectStatus,
  updateProjectMembers,
} from '../controllers/projectController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('admin', 'member', 'client'), listProjects);
router.post('/', requireRole('admin'), createProject);
router.patch('/:id/members', requireRole('admin'), updateProjectMembers);
router.patch('/:id/status', requireRole('admin'), updateProjectStatus);

export default router;
