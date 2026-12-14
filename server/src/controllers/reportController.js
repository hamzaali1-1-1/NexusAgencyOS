import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Project } from '../models/Project.js';
import { TimeLog } from '../models/TimeLog.js';
import { Invoice } from '../models/Invoice.js';
import { formatYearMonth, getRetainerUsage } from '../services/retainer.js';

export async function getSummary(req, res, next) {
  try {
    const isClient = req.user.role === 'client';
    const isMember = req.user.role === 'member';
    const assignedClientIds = isMember
      ? await Project.distinct('client', { members: req.user._id })
      : [];

    const clientFilter = isClient
      ? { _id: req.user.clientId || new mongoose.Types.ObjectId() }
      : isMember
        ? { _id: { $in: assignedClientIds } }
        : {};
    const projectFilter = isClient
      ? { client: req.user.clientId || new mongoose.Types.ObjectId() }
      : isMember
        ? { members: req.user._id }
        : {};
    const logFilter = isClient
      ? { client: req.user.clientId || new mongoose.Types.ObjectId() }
      : isMember
        ? { user: req.user._id }
        : {};

    const [totalClients, totalProjects, logAgg, projectStatusAgg, clientDocs] = await Promise.all([
      Client.countDocuments(clientFilter),
      Project.countDocuments(projectFilter),
      TimeLog.aggregate([
        { $match: logFilter },
        {
          $group: {
            _id: null,
            totalHours: { $sum: '$hours' },
            uninvoicedHours: {
              $sum: { $cond: [{ $eq: ['$invoiced', false] }, '$hours', 0] },
            },
          },
        },
      ]),
      Project.aggregate([
        { $match: projectFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Client.find(clientFilter).select('_id name company').sort({ company: 1 }).lean(),
    ]);

    const projectsByStatus = { todo: 0, in_progress: 0, done: 0 };
    for (const row of projectStatusAgg) {
      if (row._id in projectsByStatus) {
        projectsByStatus[row._id] = row.count;
      }
    }

    const currentMonth = formatYearMonth(new Date());
    const retainerHealth = await Promise.all(
      clientDocs.map(async (c) => {
        const usage = await getRetainerUsage(c._id, currentMonth);
        const reportRow = {
          clientId: String(c._id),
          company: c.company,
          clientName: c.name,
          ...usage,
        };
        if (isMember) delete reportRow.hourlyRate;
        return reportRow;
      })
    );

    let totalBilled = 0;
    let pendingInvoices = 0;

    if (!isMember) {
      const invoiceFilter = isClient
        ? { client: req.user.clientId || new mongoose.Types.ObjectId() }
        : {};
      const invoices = await Invoice.find(invoiceFilter).select('total amountPaid status').lean();
      for (const inv of invoices) {
        totalBilled += Number(inv.amountPaid ?? (inv.status === 'paid' ? inv.total : 0) ?? 0);
        if (!['paid', 'cancelled'].includes(inv.status)) pendingInvoices += 1;
      }
    }

    return res.json({
      success: true,
      summary: {
        totalClients,
        totalProjects,
        totalHours: Number((logAgg[0]?.totalHours || 0).toFixed(2)),
        uninvoicedHours: Number((logAgg[0]?.uninvoicedHours || 0).toFixed(2)),
        totalBilled: Number(totalBilled.toFixed(2)),
        pendingInvoices,
        projectsByStatus,
        retainerHealth: retainerHealth.filter((r) => r.hasActiveRetainer || r.used > 0),
        currentMonth,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getHoursByClient(req, res, next) {
  try {
    const match = {};
    if (req.user.role === 'client') {
      match.client = req.user.clientId || new mongoose.Types.ObjectId();
    } else if (req.user.role === 'member') {
      match.user = req.user._id;
    }

    const rows = await TimeLog.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$client',
          totalHours: { $sum: '$hours' },
          invoicedHours: {
            $sum: { $cond: [{ $eq: ['$invoiced', true] }, '$hours', 0] },
          },
          uninvoicedHours: {
            $sum: { $cond: [{ $eq: ['$invoiced', false] }, '$hours', 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'clients',
          localField: '_id',
          foreignField: '_id',
          as: 'clientDoc',
        },
      },
      { $unwind: '$clientDoc' },
      {
        $project: {
          _id: 0,
          clientId: '$_id',
          clientName: '$clientDoc.name',
          company: '$clientDoc.company',
          totalHours: { $round: ['$totalHours', 2] },
          invoicedHours: { $round: ['$invoicedHours', 2] },
          uninvoicedHours: { $round: ['$uninvoicedHours', 2] },
        },
      },
      { $sort: { totalHours: -1 } },
    ]);

    return res.json({ success: true, hoursByClient: rows });
  } catch (err) {
    next(err);
  }
}
