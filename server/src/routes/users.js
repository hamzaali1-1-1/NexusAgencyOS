import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';
import { createClientPortal, createTeamMember, listWorkspaceUsers, setWorkspaceUserStatus } from '../controllers/userController.js';

const router = Router();
router.use(authenticate, requireRole('admin'));
router.get('/', listWorkspaceUsers);
router.patch('/:id/status', setWorkspaceUserStatus);
router.post('/team', createTeamMember);
router.post('/clients/:clientId/portal', createClientPortal);
export default router;
