import mongoose from 'mongoose';
import { Invoice } from '../models/Invoice.js';
import { generateInvoiceForClient, streamInvoicePdf } from '../services/invoice.js';
import { emitRealtimeEvent } from '../services/realtime.js';

export async function listInvoices(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'client') {
      if (!req.user.clientId) {
        return res.json({ success: true, invoices: [] });
      }
      filter.client = req.user.clientId;
    }

    const invoices = await Invoice.find(filter)
      .populate('client', 'name company email')
      .sort({ createdAt: -1 });

    return res.json({ success: true, invoices });
  } catch (err) {
    next(err);
  }
}

export async function getInvoice(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice ID' });
    }

    const invoice = await Invoice.findById(id).populate('client', 'name company email');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    if (
      req.user.role === 'client' &&
      (!req.user.clientId || String(invoice.client?._id) !== String(req.user.clientId))
    ) {
      return res.status(403).json({ success: false, message: 'Forbidden: cannot view another client invoice' });
    }

    return res.json({ success: true, invoice });
  } catch (err) {
    next(err);
  }
}

export async function generateInvoice(req, res, next) {
  try {
    const { clientId, periodStart, periodEnd } = req.body || {};
    const invoice = await generateInvoiceForClient({ clientId, periodStart, periodEnd });
    emitRealtimeEvent({
      type: 'invoice:created',
      entity: 'invoice',
      action: 'created',
      summary: `Generated invoice ${invoice.invoiceNumber} ($${Number(invoice.total || 0).toFixed(2)}) for ${invoice.client?.company || 'Client'}`,
      clientId: invoice.client?._id || clientId,
      docId: invoice._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });
    return res.status(201).json({ success: true, invoice });
  } catch (err) {
    next(err);
  }
}

export async function updateInvoiceStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice ID' });
    }
    if (!['draft', 'sent', 'cancelled'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status can be draft, sent, or cancelled. Record payments to mark an invoice paid.' });
    }

    const existing = await Invoice.findById(id).select('amountPaid status');
    if (!existing) return res.status(404).json({ success: false, message: 'Invoice not found' });
    if (['paid', 'cancelled'].includes(existing.status)) return res.status(409).json({ success: false, message: 'Paid or cancelled invoices cannot change status' });
    if (existing.status === 'partially_paid' && status !== 'sent') return res.status(409).json({ success: false, message: 'Partially paid invoices must remain sent until paid in full' });
    if (status === 'cancelled' && Number(existing.amountPaid || 0) > 0) return res.status(409).json({ success: false, message: 'An invoice with recorded payments cannot be cancelled' });

    const statusFilter = { _id: id, status: existing.status };
    if (status === 'cancelled') statusFilter.$expr = { $eq: [{ $ifNull: ['$amountPaid', 0] }, 0] };
    const invoice = await Invoice.findOneAndUpdate(
      statusFilter,
      { status },
      { returnDocument: 'after', runValidators: true }
    ).populate('client', 'name company email');

    if (!invoice) {
      return res.status(409).json({ success: false, message: 'Invoice changed while this update was being saved. Refresh and try again.' });
    }

    emitRealtimeEvent({
      type: 'invoice:updated',
      entity: 'invoice',
      action: 'updated',
      summary: `Marked invoice ${invoice.invoiceNumber} as ${status}`,
      clientId: invoice.client?._id || invoice.client,
      docId: invoice._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.json({ success: true, invoice });
  } catch (err) {
    next(err);
  }
}

export async function recordInvoicePayment(req, res, next) {
  try {
    const { id } = req.params;
    const { amount, paidAt = new Date(), method = 'other', reference = '', note = '' } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid invoice ID' });
    const parsedAmount = Number(amount);
    const paymentDate = new Date(paidAt);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || !Number.isFinite(Number(parsedAmount.toFixed(2)))) return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    if (Number.isNaN(paymentDate.getTime())) return res.status(400).json({ success: false, message: 'Valid payment date is required' });
    if (!['bank_transfer', 'cash', 'card', 'other'].includes(method)) return res.status(400).json({ success: false, message: 'Invalid payment method' });
    if (typeof reference !== 'string' || reference.length > 120 || typeof note !== 'string' || note.length > 500) return res.status(400).json({ success: false, message: 'Payment reference or note is too long' });
    const roundedAmount = Number(parsedAmount.toFixed(2));
    const payment = { amount: roundedAmount, paidAt: paymentDate, method, reference: reference.trim(), note: note.trim() };
    const paidAfter = {
      $divide: [{
        $round: [{
          $multiply: [{ $add: [{ $ifNull: ['$amountPaid', 0] }, roundedAmount] }, 100],
        }, 0],
      }, 100],
    };
    const invoice = await Invoice.findOneAndUpdate(
      {
        _id: id,
        status: { $in: ['sent', 'partially_paid', 'overdue'] },
        $expr: { $lte: [paidAfter, '$total'] },
      },
      [{ $set: {
        amountPaid: paidAfter,
        payments: { $concatArrays: [{ $ifNull: ['$payments', []] }, [payment]] },
        status: { $cond: [{ $gte: [paidAfter, '$total'] }, 'paid', 'partially_paid'] },
      } }],
      { returnDocument: 'after' }
    ).populate('client', 'name company email');
    if (!invoice) return res.status(409).json({ success: false, message: 'Invoice is not payable or payment exceeds its remaining balance' });
    emitRealtimeEvent({
      type: 'invoice:payment', entity: 'invoice', action: 'payment recorded',
      summary: `Recorded a ${invoice.currency} ${roundedAmount.toFixed(2)} payment for invoice ${invoice.invoiceNumber}`,
      clientId: invoice.client?._id, docId: invoice._id, actorName: req.user.name, actorId: req.user._id,
    });
    return res.json({ success: true, invoice });
  } catch (err) { next(err); }
}

export async function downloadInvoicePdf(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice ID' });
    }

    const invoice = await Invoice.findById(id).populate('client', 'name company email');
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    if (
      req.user.role === 'client' &&
      (!req.user.clientId || String(invoice.client?._id) !== String(req.user.clientId))
    ) {
      return res.status(403).json({ success: false, message: 'Forbidden: cannot download another client invoice' });
    }

    streamInvoicePdf(invoice, res);
  } catch (err) {
    next(err);
  }
}
