import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { emitRealtimeEvent } from '../services/realtime.js';

const statuses = ['todo', 'in_progress', 'in_review', 'completed', 'blocked'];
const priorities = ['low', 'medium', 'high', 'urgent'];

async function canAccessProject(user, project) {
  if (user.role === 'admin') return true;
  if (user.role === 'client') return String(project.client) === String(user.clientId);
  return project.members.some((id) => String(id) === String(user._id));
}

export async function listTasks(req, res, next) {
  try {
    const filter = {};
    if (req.query.projectId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.projectId)) return res.status(400).json({ success: false, message: 'Invalid projectId' });
      filter.project = req.query.projectId;
    }
    if (req.query.status) {
      if (!statuses.includes(req.query.status)) return res.status(400).json({ success: false, message: 'Invalid task status' });
      filter.status = req.query.status;
    }
    if (req.user.role === 'member') {
      filter.assignee = req.user._id;
      const assignedProjects = await Project.distinct('_id', { members: req.user._id });
      filter.project = { $in: req.query.projectId && assignedProjects.some((id) => String(id) === req.query.projectId) ? [req.query.projectId] : req.query.projectId ? [] : assignedProjects };
    }
    if (req.user.role === 'client') {
      const ownProjects = await Project.distinct('_id', { client: req.user.clientId || new mongoose.Types.ObjectId() });
      filter.project = { $in: req.query.projectId && ownProjects.some((id) => String(id) === req.query.projectId) ? [req.query.projectId] : req.query.projectId ? [] : ownProjects };
    }
    let query = Task.find(filter);
    if (req.user.role === 'client') query = query.select('-description -assignee');
    query = query.populate('project', 'title client');
    if (req.user.role !== 'client') query = query.populate('assignee', 'name');
    const tasks = await query.sort({ dueDate: 1, updatedAt: -1 }).limit(200);
    const visible = tasks;
    return res.json({ success: true, tasks: visible });
  } catch (err) { next(err); }
}

export async function createTask(req, res, next) {
  try {
    const { title, description = '', projectId, assigneeId = null, priority = 'medium', dueDate = null, estimatedHours = 0 } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) return res.status(400).json({ success: false, message: 'Task title is required' });
    if (!mongoose.Types.ObjectId.isValid(projectId)) return res.status(400).json({ success: false, message: 'Valid projectId is required' });
    if (!priorities.includes(priority)) return res.status(400).json({ success: false, message: 'Invalid priority' });
    const project = await Project.findById(projectId);
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    if (!await canAccessProject(req.user, project)) return res.status(403).json({ success: false, message: 'You do not have access to this project' });
    if (assigneeId) {
      if (!mongoose.Types.ObjectId.isValid(assigneeId)) return res.status(400).json({ success: false, message: 'Invalid assigneeId' });
      const assignee = await User.findOne({ _id: assigneeId, role: 'member', active: true });
      if (!assignee || !project.members.some((id) => String(id) === String(assignee._id))) return res.status(400).json({ success: false, message: 'Assignee must be an active member of this project' });
    }
    const estimate = Number(estimatedHours);
    if (!Number.isFinite(estimate) || estimate < 0 || estimate > 10000) return res.status(400).json({ success: false, message: 'Estimated hours must be a non-negative number' });
    const task = await Task.create({ title: title.trim(), description: String(description).trim(), project: project._id, assignee: assigneeId, priority, dueDate: dueDate ? new Date(dueDate) : null, estimatedHours: estimate });
    const populated = await Task.findById(task._id).populate('project', 'title client').populate('assignee', 'name');
    emitRealtimeEvent({ type: 'task:created', entity: 'task', action: 'created', summary: `Created task ${task.title}`, clientId: project.client, docId: task._id, actorName: req.user.name, actorId: req.user._id, recipientUserId: assigneeId });
    return res.status(201).json({ success: true, task: populated });
  } catch (err) { next(err); }
}

export async function updateTask(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ success: false, message: 'Invalid task ID' });
    const task = await Task.findById(id).populate('project', 'title client members');
    if (!task) return res.status(404).json({ success: false, message: 'Task not found' });
    if (!await canAccessProject(req.user, task.project)) return res.status(403).json({ success: false, message: 'You do not have access to this task' });
    if (req.user.role === 'client') return res.status(403).json({ success: false, message: 'Client portal tasks are read-only' });
    const body = req.body || {};
    if (req.user.role === 'member') {
      if (!task.assignee || String(task.assignee) !== String(req.user._id)) return res.status(403).json({ success: false, message: 'Members can update only their assigned tasks' });
      if (Object.keys(body).some((key) => key !== 'status') || !statuses.includes(body.status)) return res.status(403).json({ success: false, message: 'Members can only update task status' });
      task.status = body.status;
    } else {
      const allowed = ['title', 'description', 'priority', 'status', 'dueDate', 'estimatedHours', 'assigneeId'];
      if (Object.keys(body).some((key) => !allowed.includes(key))) return res.status(400).json({ success: false, message: 'Unsupported task field' });
      if (body.title !== undefined) { if (typeof body.title !== 'string' || !body.title.trim()) return res.status(400).json({ success: false, message: 'Task title is required' }); task.title = body.title.trim(); }
      if (body.description !== undefined) task.description = String(body.description).trim();
      if (body.priority !== undefined) { if (!priorities.includes(body.priority)) return res.status(400).json({ success: false, message: 'Invalid priority' }); task.priority = body.priority; }
      if (body.status !== undefined) { if (!statuses.includes(body.status)) return res.status(400).json({ success: false, message: 'Invalid status' }); task.status = body.status; }
      if (body.dueDate !== undefined) { const date = body.dueDate ? new Date(body.dueDate) : null; if (date && Number.isNaN(date.getTime())) return res.status(400).json({ success: false, message: 'Invalid dueDate' }); task.dueDate = date; }
      if (body.estimatedHours !== undefined) { const estimate = Number(body.estimatedHours); if (!Number.isFinite(estimate) || estimate < 0 || estimate > 10000) return res.status(400).json({ success: false, message: 'Invalid estimatedHours' }); task.estimatedHours = estimate; }
      if (body.assigneeId !== undefined) {
        if (body.assigneeId === null || body.assigneeId === '') task.assignee = null;
        else {
          const member = await User.findOne({ _id: body.assigneeId, role: 'member', active: true });
          if (!member || !task.project.members.some((memberId) => String(memberId) === String(member._id))) return res.status(400).json({ success: false, message: 'Assignee must be an active member of this project' });
          task.assignee = member._id;
        }
      }
    }
    await task.save();
    const result = await Task.findById(task._id).populate('project', 'title client').populate('assignee', 'name');
    emitRealtimeEvent({ type: 'task:updated', entity: 'task', action: 'updated', summary: `Updated task ${task.title}`, clientId: task.project.client, docId: task._id, actorName: req.user.name, actorId: req.user._id });
    return res.json({ success: true, task: result });
  } catch (err) { next(err); }
}
