import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Retainer } from '../models/Retainer.js';
import { TimeLog } from '../models/TimeLog.js';
import { HttpError } from '../utils/httpError.js';

/**
 * Format a Date object as YYYY-MM in UTC.
 */
export function formatYearMonth(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Compute monthly retainer allocation, logged hours, remaining hours, and overLimit status.
 */
export async function getRetainerUsage(clientId, month) {
  if (!mongoose.Types.ObjectId.isValid(clientId)) {
    throw new HttpError(400, 'Invalid client ID');
  }

  const clientExists = await Client.exists({ _id: clientId });
  if (!clientExists) {
    throw new HttpError(404, 'Client not found');
  }

  const targetMonth = month || formatYearMonth(new Date());
  if (!/^\d{4}-\d{2}$/.test(targetMonth)) {
    throw new HttpError(400, 'Month must be in YYYY-MM format');
  }

  const [yearStr, monthStr] = targetMonth.split('-');
  const year = Number(yearStr);
  const monthNum = Number(monthStr);
  if (monthNum < 1 || monthNum > 12) {
    throw new HttpError(400, 'Invalid month value');
  }

  const start = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthNum, 1, 0, 0, 0, 0));

  const activeRetainer = await Retainer.findOne({ client: clientId, active: true }).sort({
    updatedAt: -1,
    createdAt: -1,
  });

  const aggregation = await TimeLog.aggregate([
    {
      $match: {
        client: new mongoose.Types.ObjectId(clientId),
        date: { $gte: start, $lt: end },
        $or: [{ billable: true }, { billable: { $exists: false } }],
      },
    },
    {
      $group: {
        _id: null,
        totalHours: { $sum: '$hours' },
      },
    },
  ]);

  const allocated = activeRetainer ? Number(activeRetainer.monthlyHours) : 0;
  const hourlyRate = activeRetainer ? Number(activeRetainer.hourlyRate) : 0;
  const used = Number((aggregation[0]?.totalHours || 0).toFixed(2));
  const remaining = Number(Math.max(0, allocated - used).toFixed(2));
  const overLimit = used > allocated;

  return {
    clientId: String(clientId),
    month: targetMonth,
    hasActiveRetainer: Boolean(activeRetainer),
    hourlyRate,
    allocated,
    used,
    remaining,
    overLimit,
  };
}
