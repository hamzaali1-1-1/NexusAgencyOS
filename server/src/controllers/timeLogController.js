import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { TimeLog } from '../models/TimeLog.js';
import { Retainer } from '../models/Retainer.js';
import { formatYearMonth, getRetainerUsage } from '../services/retainer.js';
import { emitRealtimeEvent } from '../services/realtime.js';

function parseDateFilter(value, isEnd) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return new Date(`${value.trim()}${isEnd ? 'T23:59:59.999Z' : 'T00:00:00.000Z'}`);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function listTimeLogs(req, res, next) {
  try {
    const { clientId, projectId, from, to } = req.query;
    const filter = {};

    if (req.user.role === 'member') {
      filter.user = req.user._id;
    } else if (req.user.role === 'client') {
      if (!req.user.clientId) {
        return res.json({ success: true, timeLogs: [] });
      }
      filter.client = req.user.clientId;
    }

    if (clientId && req.user.role !== 'client') {
      if (!mongoose.Types.ObjectId.isValid(clientId)) {
        return res.status(400).json({ success: false, message: 'Invalid clientId filter' });
      }
      filter.client = clientId;
    }

    if (projectId) {
      if (!mongoose.Types.ObjectId.isValid(projectId)) {
        return res.status(400).json({ success: false, message: 'Invalid projectId filter' });
      }
      filter.project = projectId;
    }

    if (from || to) {
      filter.date = {};
      if (from) {
        const start = parseDateFilter(from, false);
        if (!start) return res.status(400).json({ success: false, message: 'Invalid from date' });
        filter.date.$gte = start;
      }
      if (to) {
        const end = parseDateFilter(to, true);
        if (!end) return res.status(400).json({ success: false, message: 'Invalid to date' });
        filter.date.$lte = end;
      }
    }

    const timeLogs = await TimeLog.find(filter)
      .select(req.user.role === 'admin' ? '' : '-hourlyRateSnapshot')
      .populate('user', req.user.role === 'client' ? 'name' : 'name email role')
      .populate('project', 'title status')
      .populate('client', 'name company')
      .sort({ date: -1, createdAt: -1 });

    return res.json({ success: true, timeLogs });
  } catch (err) {
    next(err);
  }
}

export async function createTimeLog(req, res, next) {
  try {
    const { projectId, project, clientId, client, hours, date, note, billable = true } = req.body || {};
    const targetProjectId = projectId || project;

    if (!targetProjectId || !mongoose.Types.ObjectId.isValid(targetProjectId)) {
      return res.status(400).json({ success: false, message: 'Valid projectId is required' });
    }

    const projectDoc = await Project.findById(targetProjectId);
    if (!projectDoc) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }
    if (req.user.role === 'member' && !projectDoc.members.some((memberId) => String(memberId) === String(req.user._id))) {
      return res.status(403).json({ success: false, message: 'You can only log time on projects assigned to you' });
    }

    const explicitClientId = clientId || client;
    if (explicitClientId) {
      if (!mongoose.Types.ObjectId.isValid(explicitClientId)) {
        return res.status(400).json({ success: false, message: 'Invalid clientId' });
      }
      if (String(explicitClientId) !== String(projectDoc.client)) {
        return res.status(400).json({
          success: false,
          message: 'Selected project does not belong to the specified client',
        });
      }
    }

    const parsedHours = Number(hours);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
      return res.status(400).json({ success: false, message: 'Hours must be greater than 0 and at most 24' });
    }
    if (typeof billable !== 'boolean') return res.status(400).json({ success: false, message: 'billable must be a boolean' });

    const parsedDate = parseDateFilter(date || new Date().toISOString().slice(0, 10), false);
    if (!parsedDate) {
      return res.status(400).json({ success: false, message: 'Valid date is required' });
    }

    const activeRetainer = await Retainer.findOne({ client: projectDoc.client, active: true }).sort({
      updatedAt: -1,
      createdAt: -1,
    });
    const timeLog = await TimeLog.create({
      user: req.user._id,
      project: projectDoc._id,
      client: projectDoc.client,
      hours: parsedHours,
      billable,
      hourlyRateSnapshot: activeRetainer ? Number(activeRetainer.hourlyRate) : null,
      date: parsedDate,
      note: typeof note === 'string' ? note.trim() : '',
    });

    const month = formatYearMonth(parsedDate);
    const usage = await getRetainerUsage(projectDoc.client, month);
    if (req.user.role === 'member') delete usage.hourlyRate;

    let populatedQuery = TimeLog.findById(timeLog._id);
    if (req.user.role !== 'admin') populatedQuery = populatedQuery.select('-hourlyRateSnapshot');
    const populated = await populatedQuery
      .populate('user', 'name email role')
      .populate('project', 'title status')
      .populate('client', 'name company');

    emitRealtimeEvent({
      type: 'timelog:created',
      entity: 'timelog',
      action: 'created',
      summary: `${req.user.name} logged ${parsedHours}h on ${populated.project?.title || 'Project'} (${populated.client?.company || 'Client'})`,
      clientId: projectDoc.client,
      docId: timeLog._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.status(201).json({
      success: true,
      timeLog: populated,
      overLimit: usage.overLimit,
      usage,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTimeLog(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid time log ID' });
    }

    const log = await TimeLog.findById(id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'Time log not found' });
    }

    if (req.user.role === 'member' && String(log.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: members can only edit own time logs' });
    }

    if (log.invoiced) {
      return res.status(400).json({ success: false, message: 'Invoiced time logs cannot be edited' });
    }

    const { projectId, project, hours, date, note, billable } = req.body || {};
    const targetProjectId = projectId || project;

    if (targetProjectId !== undefined) {
      if (!mongoose.Types.ObjectId.isValid(targetProjectId)) {
        return res.status(400).json({ success: false, message: 'Invalid projectId' });
      }
      const projectDoc = await Project.findById(targetProjectId);
      if (!projectDoc) {
        return res.status(404).json({ success: false, message: 'Project not found' });
      }
      if (req.user.role === 'member' && !projectDoc.members.some((memberId) => String(memberId) === String(req.user._id))) {
        return res.status(403).json({ success: false, message: 'You can only move time logs to projects assigned to you' });
      }
      log.project = projectDoc._id;
      log.client = projectDoc.client;
      const activeRetainer = await Retainer.findOne({ client: projectDoc.client, active: true }).sort({
        updatedAt: -1,
        createdAt: -1,
      });
      log.hourlyRateSnapshot = activeRetainer ? Number(activeRetainer.hourlyRate) : null;
    }

    if (hours !== undefined) {
      const parsedHours = Number(hours);
      if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 24) {
        return res.status(400).json({ success: false, message: 'Hours must be greater than 0 and at most 24' });
      }
      log.hours = parsedHours;
    }

    if (date !== undefined) {
      const parsedDate = parseDateFilter(date, false);
      if (!parsedDate) {
        return res.status(400).json({ success: false, message: 'Valid date is required' });
      }
      log.date = parsedDate;
    }

    if (note !== undefined) {
      log.note = typeof note === 'string' ? note.trim() : '';
    }
    if (billable !== undefined) {
      if (typeof billable !== 'boolean') return res.status(400).json({ success: false, message: 'billable must be a boolean' });
      log.billable = billable;
    }

    await log.save();

    let populatedQuery = TimeLog.findById(log._id);
    if (req.user.role !== 'admin') populatedQuery = populatedQuery.select('-hourlyRateSnapshot');
    const populated = await populatedQuery
      .populate('user', 'name email role')
      .populate('project', 'title status')
      .populate('client', 'name company');

    emitRealtimeEvent({
      type: 'timelog:updated',
      entity: 'timelog',
      action: 'updated',
      summary: `${req.user.name} updated time log (${populated.hours}h on ${populated.project?.title || 'Project'})`,
      clientId: log.client,
      docId: log._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.json({ success: true, timeLog: populated });
  } catch (err) {
    next(err);
  }
}

export async function deleteTimeLog(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid time log ID' });
    }

    const log = await TimeLog.findById(id);
    if (!log) {
      return res.status(404).json({ success: false, message: 'Time log not found' });
    }

    if (req.user.role === 'member' && String(log.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: members can only delete own time logs' });
    }

    if (log.invoiced) {
      return res.status(400).json({ success: false, message: 'Invoiced time logs cannot be deleted' });
    }

    await log.deleteOne();
    emitRealtimeEvent({
      type: 'timelog:deleted',
      entity: 'timelog',
      action: 'deleted',
      summary: `${req.user.name} deleted a ${log.hours}h time log`,
      clientId: log.client,
      docId: log._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });
    return res.json({ success: true, message: 'Time log deleted' });
  } catch (err) {
    next(err);
  }
}
