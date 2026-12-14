import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { Client } from '../models/Client.js';
import { Retainer } from '../models/Retainer.js';
import { TimeLog } from '../models/TimeLog.js';
import { Invoice } from '../models/Invoice.js';
import { WorkspaceSettings } from '../models/WorkspaceSettings.js';
import { HttpError } from '../utils/httpError.js';

/**
 * Parse a YYYY-MM-DD or ISO date string into start-of-day or end-of-day UTC Date.
 */
function parseBoundaryDate(value, isEnd) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const suffix = isEnd ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
    return new Date(`${value.trim()}${suffix}`);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Generate the next sequential invoice number for the current YYYYMM month.
 */
async function generateNextInvoiceNumber(referenceDate = new Date()) {
  const year = referenceDate.getUTCFullYear();
  const month = String(referenceDate.getUTCMonth() + 1).padStart(2, '0');
  const prefix = `INV-${year}${month}-`;

  const latest = await Invoice.findOne({
    invoiceNumber: { $regex: `^${prefix}\\d{4}$` },
  })
    .sort({ invoiceNumber: -1 })
    .lean();

  let nextSeq = 1;
  if (latest?.invoiceNumber) {
    const seqPart = Number(latest.invoiceNumber.slice(prefix.length));
    if (!Number.isNaN(seqPart)) {
      nextSeq = seqPart + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

/**
 * Collect uninvoiced time logs for a client in [periodStart, periodEnd], create an invoice,
 * and mark those logs as invoiced.
 */
export async function generateInvoiceForClient({ clientId, periodStart, periodEnd }) {
  if (!mongoose.Types.ObjectId.isValid(clientId)) {
    throw new HttpError(400, 'Valid clientId is required');
  }

  const client = await Client.findById(clientId);
  if (!client) {
    throw new HttpError(404, 'Client not found');
  }

  const start = parseBoundaryDate(periodStart, false);
  const end = parseBoundaryDate(periodEnd, true);
  if (!start || !end) {
    throw new HttpError(400, 'Valid periodStart and periodEnd dates are required');
  }
  if (start > end) {
    throw new HttpError(400, 'periodStart must be before or equal to periodEnd');
  }

  const logs = await TimeLog.find({
    client: clientId,
    invoiced: false,
    date: { $gte: start, $lte: end },
    $or: [{ billable: true }, { billable: { $exists: false } }],
  })
    .populate('project', 'title')
    .sort({ date: 1, createdAt: 1 });

  if (logs.length === 0) {
    throw new HttpError(400, 'No uninvoiced time logs found for this client in the specified period');
  }

  const activeRetainer = await Retainer.findOne({ client: clientId, active: true }).sort({
    updatedAt: -1,
    createdAt: -1,
  });
  const rate = activeRetainer ? Number(activeRetainer.hourlyRate) : 0;

  const items = logs.map((log) => {
    const projectTitle = log.project?.title || 'Project Work';
    const logDate = new Date(log.date).toISOString().slice(0, 10);
    const description = log.note
      ? `${projectTitle} (${logDate}) - ${log.note}`
      : `${projectTitle} (${logDate})`;
    const hours = Number(log.hours);
    const lineRate = log.hourlyRateSnapshot == null ? rate : Number(log.hourlyRateSnapshot);
    const amount = Number((hours * lineRate).toFixed(2));
    return { description, hours, rate: lineRate, amount };
  });

  const total = Number(items.reduce((sum, item) => sum + item.amount, 0).toFixed(2));
  const invoiceNumber = await generateNextInvoiceNumber(new Date());
  const workspaceSettings = await WorkspaceSettings.findById('workspace').lean();

  const invoice = await Invoice.create({
    client: clientId,
    invoiceNumber,
    generationKey: `${String(clientId)}:${start.toISOString()}:${end.toISOString()}`,
    periodStart: start,
    periodEnd: end,
    items,
    total,
    currency: workspaceSettings?.currency || 'USD',
    workspaceName: workspaceSettings?.workspaceName || 'Nexus AgencyOS',
    status: 'draft',
  });

  const logIds = logs.map((log) => log._id);
  await TimeLog.updateMany(
    { _id: { $in: logIds } },
    { $set: { invoiced: true, invoice: invoice._id } }
  );

  return Invoice.findById(invoice._id).populate('client', 'name company email');
}

/**
 * Stream a formatted PDF invoice directly to an Express HTTP response.
 */
export function streamInvoicePdf(invoice, res) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);

  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  doc.pipe(res);
  const currency = invoice.currency || 'USD';
  const formatAmount = (amount) => `${currency} ${Number(amount).toFixed(2)}`;

  // Header
  doc.fontSize(22).fillColor('#0f172a').text(invoice.workspaceName || 'NEXUS AGENCYOS', 50, 50);
  doc.fontSize(10).fillColor('#475569').text('Agency Operations & Client Billing', 50, 76);

  doc.fontSize(18).fillColor('#1d4ed8').text('INVOICE', 400, 50, { align: 'right' });
  doc.fontSize(10).fillColor('#0f172a').text(invoice.invoiceNumber, 400, 74, { align: 'right' });
  doc.fontSize(10).fillColor('#475569').text(`Status: ${invoice.status.toUpperCase()}`, 400, 88, {
    align: 'right',
  });

  doc.moveTo(50, 112).lineTo(545, 112).strokeColor('#cbd5e1').stroke();

  // Client & Period metadata
  const client = invoice.client || {};
  doc.fontSize(10).fillColor('#64748b').text('BILLED TO', 50, 130);
  doc.fontSize(12).fillColor('#0f172a').text(client.company || client.name || 'Client', 50, 146);
  if (client.name) doc.fontSize(10).fillColor('#334155').text(`Attn: ${client.name}`, 50, 162);
  if (client.email) doc.fontSize(10).fillColor('#334155').text(client.email, 50, 176);

  const startStr = new Date(invoice.periodStart).toISOString().slice(0, 10);
  const endStr = new Date(invoice.periodEnd).toISOString().slice(0, 10);
  const issuedStr = new Date(invoice.createdAt || Date.now()).toISOString().slice(0, 10);

  doc.fontSize(10).fillColor('#64748b').text('BILLING DETAILS', 340, 130);
  doc.fontSize(10).fillColor('#0f172a').text(`Issued: ${issuedStr}`, 340, 146);
  doc.fontSize(10).fillColor('#0f172a').text(`Period: ${startStr} to ${endStr}`, 340, 162);

  // Table header
  let y = 215;
  doc.rect(50, y, 495, 24).fill('#f1f5f9');
  doc.fillColor('#0f172a').fontSize(10);
  doc.text('Description', 58, y + 7, { width: 235 });
  doc.text('Hours', 300, y + 7, { width: 50, align: 'right' });
  doc.text('Rate', 365, y + 7, { width: 80, align: 'right' });
  doc.text('Amount', 455, y + 7, { width: 82, align: 'right' });

  y += 30;
  doc.fontSize(9.5).fillColor('#1e293b');

  for (const item of invoice.items || []) {
    if (y > 730) {
      doc.addPage();
      y = 50;
    }

    const rowHeight = Math.max(20, doc.heightOfString(item.description, { width: 235 }) + 8);
    doc.text(item.description, 58, y, { width: 235 });
    doc.text(Number(item.hours).toFixed(2), 300, y, { width: 50, align: 'right' });
    doc.text(formatAmount(item.rate), 365, y, { width: 80, align: 'right' });
    doc.text(formatAmount(item.amount), 455, y, { width: 82, align: 'right' });

    y += rowHeight;
    doc.moveTo(50, y - 4).lineTo(545, y - 4).strokeColor('#e2e8f0').stroke();
  }

  // Total section
  y += 14;
  if (y > 740) {
    doc.addPage();
    y = 50;
  }

  doc.fontSize(12).fillColor('#0f172a').text('Total Due:', 350, y, { width: 95, align: 'right' });
  doc.fontSize(14).fillColor('#1d4ed8').text(formatAmount(invoice.total), 455, y - 1, {
    width: 82,
    align: 'right',
  });

  const paid = Number(invoice.amountPaid || (invoice.status === 'paid' ? invoice.total : 0));
  if (paid > 0) {
    y += 22;
    doc.fontSize(10).fillColor('#475569').text('Paid:', 350, y, { width: 95, align: 'right' });
    doc.text(formatAmount(paid), 455, y, { width: 82, align: 'right' });
    y += 16;
    doc.fontSize(10).text('Balance:', 350, y, { width: 95, align: 'right' });
    doc.text(formatAmount(Math.max(0, Number(invoice.total) - paid)), 455, y, { width: 82, align: 'right' });
  }

  doc.end();
}
