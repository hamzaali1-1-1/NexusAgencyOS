import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Invoice } from '../models/Invoice.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function globalSearch(req, res, next) {
  try {
    const term = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    if (term.length < 2) return res.json({ success: true, results: [] });
    const regex = new RegExp(escapeRegex(term), 'i');
    const results = [];
    const add = (type, records, label, detail) => records.forEach((record) => results.push({ type, id: String(record._id), label: label(record), detail: detail(record) }));

    let projectFilter = {};
    if (req.user.role === 'member') projectFilter = { members: req.user._id };
    if (req.user.role === 'client') projectFilter = { client: req.user.clientId || new mongoose.Types.ObjectId() };
    const [projects, clients, tasks] = await Promise.all([
      Project.find({ ...projectFilter, title: regex }).populate('client', 'company').select('title status client').limit(6).lean(),
      req.user.role === 'admin'
        ? Client.find({ archived: { $ne: true }, $or: [{ name: regex }, { company: regex }, { email: regex }] }).select('name company email').limit(6).lean()
        : (async () => {
          const ids = await Project.distinct('client', projectFilter);
          return Client.find({ _id: { $in: ids }, archived: { $ne: true }, $or: [{ name: regex }, { company: regex }, { email: regex }] }).select('name company email').limit(6).lean();
        })(),
      (async () => {
        const accessibleProjects = req.user.role === 'admin'
          ? {}
          : { project: { $in: await Project.distinct('_id', projectFilter) } };
        if (req.user.role === 'member') accessibleProjects.assignee = req.user._id;
        return Task.find({ ...accessibleProjects, title: regex }).populate('project', 'title').select('title status project').limit(6).lean();
      })(),
    ]);
    add('project', projects, (record) => record.title, (record) => record.client?.company || 'Project');
    add('client', clients, (record) => record.company, (record) => `${record.name} · ${record.email}`);
    add('task', tasks, (record) => record.title, (record) => record.project?.title || 'Task');
    if (req.user.role === 'admin' || req.user.role === 'client') {
      const filter = req.user.role === 'client' ? { client: req.user.clientId || new mongoose.Types.ObjectId(), invoiceNumber: regex } : { invoiceNumber: regex };
      const invoices = await Invoice.find(filter).populate('client', 'company').select('invoiceNumber total currency status client').limit(6).lean();
      add('invoice', invoices, (record) => record.invoiceNumber, (record) => `${record.client?.company || ''} · ${record.currency} ${record.total}`);
    }
    if (req.user.role === 'admin') {
      const users = await User.find({ role: 'member', $or: [{ name: regex }, { email: regex }] }).select('name email').limit(6).lean();
      add('team member', users, (record) => record.name, (record) => record.email);
    }
    return res.json({ success: true, results: results.slice(0, 24) });
  } catch (err) { next(err); }
}
