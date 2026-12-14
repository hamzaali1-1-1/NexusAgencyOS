import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Retainer } from '../models/Retainer.js';
import { Project } from '../models/Project.js';
import { getRetainerUsage } from '../services/retainer.js';
import { emitRealtimeEvent } from '../services/realtime.js';

export async function listRetainers(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'client') {
      if (!req.user.clientId) {
        return res.json({ success: true, retainers: [] });
      }
      filter.client = req.user.clientId;
    } else if (req.user.role === 'member') {
      filter.client = { $in: await Project.distinct('client', { members: req.user._id }) };
    }

    let query = Retainer.find(filter);
    if (req.user.role === 'member') query = query.select('-hourlyRate');
    const retainers = await query
      .populate('client', 'name company email')
      .sort({ createdAt: -1 });

    return res.json({ success: true, retainers });
  } catch (err) {
    next(err);
  }
}

export async function createRetainer(req, res, next) {
  try {
    const { clientId, client, monthlyHours, hourlyRate, active } = req.body || {};
    const targetClientId = clientId || client;

    if (!targetClientId || !mongoose.Types.ObjectId.isValid(targetClientId)) {
      return res.status(400).json({ success: false, message: 'Valid clientId is required' });
    }

    const clientDoc = await Client.findById(targetClientId);
    if (!clientDoc || clientDoc.archived) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    const parsedHours = Number(monthlyHours);
    const parsedRate = Number(hourlyRate);
    if (!Number.isFinite(parsedHours) || parsedHours < 0) {
      return res.status(400).json({ success: false, message: 'monthlyHours must be a non-negative number' });
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      return res.status(400).json({ success: false, message: 'hourlyRate must be a non-negative number' });
    }

    const isActive = active === undefined ? true : Boolean(active);
    if (isActive) {
      await Retainer.updateMany({ client: targetClientId, active: true }, { $set: { active: false } });
    }

    const retainer = await Retainer.create({
      client: targetClientId,
      monthlyHours: parsedHours,
      hourlyRate: parsedRate,
      active: isActive,
    });

    const populated = await Retainer.findById(retainer._id).populate('client', 'name company email');
    emitRealtimeEvent({
      type: 'retainer:updated',
      entity: 'retainer',
      action: 'updated',
      summary: `Updated retainer for ${populated.client?.company || 'Client'} (${parsedHours}h @ $${parsedRate}/hr)`,
      clientId: targetClientId,
      docId: retainer._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });
    return res.status(201).json({ success: true, retainer: populated });
  } catch (err) {
    next(err);
  }
}

export async function getUsage(req, res, next) {
  try {
    const { clientId } = req.params;
    const { month } = req.query;

    if (req.user.role === 'client') {
      if (!req.user.clientId || String(req.user.clientId) !== String(clientId)) {
        return res.status(403).json({ success: false, message: 'Forbidden: cannot view another client usage' });
      }
    } else if (req.user.role === 'member') {
      const isAssignedClient = await Project.exists({ client: clientId, members: req.user._id });
      if (!isAssignedClient) {
        return res.status(403).json({ success: false, message: 'Forbidden: no project access for this client' });
      }
    }

    const usage = await getRetainerUsage(clientId, month);
    if (req.user.role === 'member') delete usage.hourlyRate;
    return res.json({ success: true, ...usage });
  } catch (err) {
    next(err);
  }
}
