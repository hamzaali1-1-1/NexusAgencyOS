import mongoose from 'mongoose';
import { ActivityLog } from '../models/ActivityLog.js';
import { Notification } from '../models/Notification.js';

export async function listActivity(req, res, next) {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const filter = {};
    if (req.user.role === 'member') filter.actor = req.user._id;
    if (req.user.role === 'client') filter.clientId = String(req.user.clientId || '');
    let query = ActivityLog.find(filter);
    if (req.user.role !== 'admin') query = query.select('-actor');
    const activities = await query.sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ success: true, activities });
  } catch (err) { next(err); }
}

export async function listNotifications(req, res, next) {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ user: req.user._id, readAt: null }),
    ]);
    return res.json({ success: true, notifications, unreadCount });
  } catch (err) { next(err); }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (req.params.id !== 'all' && !mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid notification ID' });
    const filter = req.params.id === 'all' ? { user: req.user._id, readAt: null } : { _id: req.params.id, user: req.user._id };
    const result = await Notification.updateMany(filter, { $set: { readAt: new Date() } });
    if (req.params.id !== 'all' && result.matchedCount === 0) return res.status(404).json({ success: false, message: 'Notification not found' });
    return res.json({ success: true, markedRead: result.modifiedCount });
  } catch (err) { next(err); }
}
