import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Project } from '../models/Project.js';
import { emitRealtimeEvent } from '../services/realtime.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function listClients(req, res, next) {
  try {
    if (req.user.role === 'client') {
      if (!req.user.clientId) {
        return res.json({ success: true, clients: [] });
      }
      const ownClient = await Client.findById(req.user.clientId).select('-notes');
      return res.json({ success: true, clients: ownClient ? [ownClient] : [] });
    }

    if (req.user.role === 'member') {
      const clientIds = await Project.distinct('client', { members: req.user._id });
      const clients = await Client.find({ _id: { $in: clientIds }, archived: { $ne: true } }).select('-notes').sort({ createdAt: -1 });
      return res.json({ success: true, clients });
    }

    const filter = req.user.role === 'admin' && req.query.includeArchived === 'true'
      ? {}
      : { archived: { $ne: true } };
    const clients = await Client.find(filter).sort({ createdAt: -1 });
    return res.json({ success: true, clients });
  } catch (err) {
    next(err);
  }
}

export async function createClient(req, res, next) {
  try {
    const { name, company, email, notes } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Client contact name is required' });
    }
    if (typeof company !== 'string' || !company.trim()) {
      return res.status(400).json({ success: false, message: 'Company name is required' });
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Valid client email is required' });
    }

    const client = await Client.create({
      name: name.trim(),
      company: company.trim(),
      email: email.trim().toLowerCase(),
      notes: typeof notes === 'string' ? notes.trim() : '',
    });

    emitRealtimeEvent({
      type: 'client:created',
      entity: 'client',
      action: 'created',
      summary: `Added client ${client.company} (${client.name})`,
      clientId: client._id,
      docId: client._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.status(201).json({ success: true, client });
  } catch (err) {
    next(err);
  }
}

export async function updateClient(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }

    const { name, company, email, notes } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ success: false, message: 'Client name cannot be empty' });
      }
      updates.name = name.trim();
    }
    if (company !== undefined) {
      if (typeof company !== 'string' || !company.trim()) {
        return res.status(400).json({ success: false, message: 'Company name cannot be empty' });
      }
      updates.company = company.trim();
    }
    if (email !== undefined) {
      if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) {
        return res.status(400).json({ success: false, message: 'Valid email is required' });
      }
      updates.email = email.trim().toLowerCase();
    }
    if (notes !== undefined) {
      updates.notes = typeof notes === 'string' ? notes.trim() : '';
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid update fields provided' });
    }

    const client = await Client.findByIdAndUpdate(id, updates, { returnDocument: 'after', runValidators: true });
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    emitRealtimeEvent({
      type: 'client:updated',
      entity: 'client',
      action: 'updated',
      summary: `Updated client ${client.company}`,
      clientId: client._id,
      docId: client._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.json({ success: true, client });
  } catch (err) {
    next(err);
  }
}

async function setClientArchived(req, res, next, archived) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid client ID' });
    }

    const client = await Client.findByIdAndUpdate(
      id,
      { archived },
      { returnDocument: 'after', runValidators: true }
    );
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    emitRealtimeEvent({
      type: archived ? 'client:archived' : 'client:restored',
      entity: 'client',
      action: archived ? 'archived' : 'restored',
      summary: `${archived ? 'Archived' : 'Restored'} client ${client.company}`,
      clientId: client._id,
      docId: client._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.json({
      success: true,
      client,
      message: archived ? 'Client archived; its business records were preserved' : 'Client restored',
    });
  } catch (err) {
    next(err);
  }
}

export function archiveClient(req, res, next) {
  return setClientArchived(req, res, next, true);
}

export function restoreClient(req, res, next) {
  return setClientArchived(req, res, next, false);
}

export function deleteClient(req, res, next) {
  return archiveClient(req, res, next);
}
