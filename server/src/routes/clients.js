import { Router } from 'express';
import {
  listClients,
  createClient,
  updateClient,
  archiveClient,
  restoreClient,
  deleteClient,
} from '../controllers/clientController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('admin', 'member', 'client'), listClients);
router.post('/', requireRole('admin'), createClient);
router.put('/:id', requireRole('admin'), updateClient);
router.patch('/:id/archive', requireRole('admin'), archiveClient);
router.patch('/:id/restore', requireRole('admin'), restoreClient);
router.delete('/:id', requireRole('admin'), deleteClient);

export default router;
