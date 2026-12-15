import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import mongoose from 'mongoose';
import { emitRealtimeEvent } from '../services/realtime.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSWORD_BYTES = 72;

export async function listWorkspaceUsers(_req, res, next) {
  try {
    const users = await User.find({ role: { $in: ['admin', 'member', 'client'] } })
      .select('name email role clientId createdAt active')
      .populate('clientId', 'company')
      .sort({ role: 1, name: 1 });
    return res.json({ success: true, users });
  } catch (err) { next(err); }
}

export async function setWorkspaceUserStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { active } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }
    if (typeof active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'active must be a boolean' });
    }

    const user = await User.findById(id).select('+sessionVersion');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Account manager accounts cannot be deactivated here' });
    }
    if (user.active === active) {
      return res.json({ success: true, user: user.toJSON() });
    }

    user.active = active;
    if (!active) user.sessionVersion += 1;
    await user.save();
    emitRealtimeEvent({
      type: 'user:status',
      entity: 'user',
      action: active ? 'activated' : 'deactivated',
      summary: `${active ? 'Activated' : 'Deactivated'} account for ${user.name}`,
      clientId: user.clientId,
      docId: user._id,
      actorName: req.user.name,
      actorId: req.user._id,
    });
    return res.json({ success: true, user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function createTeamMember(req, res, next) {
  try {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ success: false, message: 'Name is required' });
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim())) return res.status(400).json({ success: false, message: 'A valid email is required' });
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) return res.status(400).json({ success: false, message: 'Temporary password must be 8 or more characters and no more than 72 bytes' });
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail })) return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12), role: 'member' });
    return res.status(201).json({ success: true, user: user.toJSON() });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    next(err);
  }
}

export async function createClientPortal(req, res, next) {
  try {
    const client = await Client.findById(req.params.clientId);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });
    const existingUser = await User.findOne({ email: client.email });
    if (existingUser) {
      if (existingUser.role === 'client' && !existingUser.clientId) {
        const duplicateClient = await Client.exists({
          _id: { $ne: client._id },
          email: client.email,
          archived: { $ne: true },
        });
        if (duplicateClient) {
          return res.status(409).json({ success: false, message: 'More than one active client record uses this email. Update the contact emails before linking a portal.' });
        }

        existingUser.clientId = client._id;
        await existingUser.save();
        emitRealtimeEvent({
          type: 'user:client-linked',
          entity: 'user',
          action: 'linked',
          summary: `Linked client portal for ${client.company}`,
          clientId: client._id,
          docId: existingUser._id,
          actorName: req.user.name,
          actorId: req.user._id,
        });
        return res.json({ success: true, user: existingUser.toJSON(), linkedExisting: true });
      }

      return res.status(409).json({ success: false, message: 'An account with this email already exists. Use a unique email address for the client portal.' });
    }
    const password = `${cryptoRandom()}aA1!`;
    const user = await User.create({ name: client.name, email: client.email, passwordHash: await bcrypt.hash(password, 12), role: 'client', clientId: client._id });
    return res.status(201).json({ success: true, user: user.toJSON(), temporaryPassword: password });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'An account with this client email already exists' });
    next(err);
  }
}

function cryptoRandom() {
  return randomBytes(8).toString('base64url');
}
