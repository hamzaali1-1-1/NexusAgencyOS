import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { emitRealtimeEvent } from '../services/realtime.js';

const VALID_STATUSES = ['todo', 'in_progress', 'done'];

export async function listProjects(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'client') {
      if (!req.user.clientId) {
        return res.json({ success: true, projects: [] });
      }
      filter.client = req.user.clientId;
    } else if (req.query.clientId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.clientId)) {
        return res.status(400).json({ success: false, message: 'Invalid clientId filter' });
      }
      filter.client = req.query.clientId;
    }
    if (req.user.role === 'member') filter.members = req.user._id;

    const query = Project.find(filter)
      .select(req.user.role === 'client' ? '-members' : '')
      .populate('client', 'name company email')
      .sort({ createdAt: -1 });
    if (req.user.role === 'admin') query.populate('members', 'name email role');
    if (req.user.role === 'member') query.populate('members', 'name');
    const projects = await query;

    return res.json({ success: true, projects });
  } catch (err) {
    next(err);
  }
}

export async function createProject(req, res, next) {
  try {
    const { clientId, client, title, status, memberIds = [] } = req.body || {};
    const targetClientId = clientId || client;

    if (!targetClientId || !mongoose.Types.ObjectId.isValid(targetClientId)) {
      return res.status(400).json({ success: false, message: 'Valid clientId is required' });
    }
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Project title is required' });
    }
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be todo, in_progress, or done' });
    }
    if (!Array.isArray(memberIds) || memberIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({ success: false, message: 'memberIds must be an array of valid user IDs' });
    }

    const uniqueMemberIds = [...new Set(memberIds.map(String))];
    const assignedMembers = await User.find({
      _id: { $in: uniqueMemberIds },
      role: 'member',
      active: true,
    }).select('_id');
    if (assignedMembers.length !== uniqueMemberIds.length) {
      return res.status(400).json({ success: false, message: 'Every assigned user must be an active team member' });
    }

    const clientDoc = await Client.findById(targetClientId);
    if (!clientDoc || clientDoc.archived) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }

    const project = await Project.create({
      client: targetClientId,
      title: title.trim(),
      status: status || 'todo',
      members: uniqueMemberIds,
    });

    const populated = await Project.findById(project._id)
      .populate('client', 'name company email')
      .populate('members', 'name email role');
    emitRealtimeEvent({
      type: 'project:created',
      entity: 'project',
      action: 'created',
      summary: `Created project "${populated.title}" for ${populated.client?.company || 'Client'}`,
      clientId: targetClientId,
      docId: project._id,
      actorName: req.user.name,
      actorId: req.user._id,
      recipientUserIds: uniqueMemberIds,
    });
    return res.status(201).json({ success: true, project: populated });
  } catch (err) {
    next(err);
  }
}

export async function updateProjectMembers(req, res, next) {
  try {
    const { id } = req.params;
    const { memberIds } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid project ID' });
    }
    if (!Array.isArray(memberIds) || memberIds.some((memberId) => !mongoose.Types.ObjectId.isValid(memberId))) {
      return res.status(400).json({ success: false, message: 'memberIds must be an array of valid user IDs' });
    }

    const uniqueMemberIds = [...new Set(memberIds.map(String))];
    const assignedMembers = await User.find({
      _id: { $in: uniqueMemberIds },
      role: 'member',
      active: true,
    }).select('_id');
    if (assignedMembers.length !== uniqueMemberIds.length) {
      return res.status(400).json({ success: false, message: 'Every assigned user must be an active team member' });
    }

    const project = await Project.findByIdAndUpdate(
      id,
      { $set: { members: uniqueMemberIds } },
      { returnDocument: 'after', runValidators: true }
    )
      .populate('client', 'name company email')
      .populate('members', 'name email role');
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    emitRealtimeEvent({
      type: 'project:members', entity: 'project', action: 'members assigned',
      summary: `Updated team assignments for "${project.title}"`, clientId: project.client?._id || project.client,
      docId: project._id, actorName: req.user.name, actorId: req.user._id, recipientUserIds: uniqueMemberIds,
    });
    return res.json({ success: true, project });
  } catch (err) {
    next(err);
  }
}

export async function updateProjectStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid project ID' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be todo, in_progress, or done' });
    }

    const project = await Project.findByIdAndUpdate(
      id,
      { status },
      { returnDocument: 'after', runValidators: true }
    ).populate('client', 'name company email');

    if (!project) {
      return res.status(404).json({ success: false, message: 'Project not found' });
    }

    emitRealtimeEvent({
      type: 'project:updated',
      entity: 'project',
      action: 'updated',
      summary: `Moved "${project.title}" to ${status.replace('_', ' ')}`,
      clientId: project.client?._id || project.client,
      docId: project._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });

    return res.json({ success: true, project });
  } catch (err) {
    next(err);
  }
}
