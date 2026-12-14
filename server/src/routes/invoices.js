import { Router } from 'express';
import {
  listInvoices,
  getInvoice,
  generateInvoice,
  updateInvoiceStatus,
  recordInvoicePayment,
  downloadInvoicePdf,
} from '../controllers/invoiceController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/role.js';

const router = Router();

router.use(authenticate);

router.get('/', requireRole('admin', 'client'), listInvoices);
router.post('/generate', requireRole('admin'), generateInvoice);
router.get('/:id', requireRole('admin', 'client'), getInvoice);
router.patch('/:id/status', requireRole('admin'), updateInvoiceStatus);
router.post('/:id/payments', requireRole('admin'), recordInvoicePayment);
router.get('/:id/pdf', requireRole('admin', 'client'), downloadInvoicePdf);

export default router;
