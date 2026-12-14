import { Router } from 'express';
import { getWorkspaceSettings, updateWorkspaceSettings } from '../controllers/settingsController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);
router.get('/', getWorkspaceSettings);
router.put('/', requireRole('admin'), updateWorkspaceSettings);

export default router;
