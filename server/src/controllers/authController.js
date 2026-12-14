import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { User } from '../models/User.js';
import { SetupLock } from '../models/SetupLock.js';
import { WorkspaceSettings } from '../models/WorkspaceSettings.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { resolveUserFromToken } from '../middleware/auth.js';
import { clearAuthCookie, createAuthToken, getAuthCookie, setAuthCookie } from '../config/auth.js';

const SETUP_LOCK_ID = 'initial-admin';
const MAX_PASSWORD_BYTES = 72;

function recordAuthActivity(user, action) {
  ActivityLog.create({ actor: user._id, actorName: user.name, action, entity: 'auth', entityId: String(user._id), clientId: user.clientId ? String(user.clientId) : null, summary: `${user.name} ${action}` })
    .catch((err) => console.error('[Activity persistence]', err.message));
}

export async function setupStatus(_req, res, next) {
  try {
    const [existingUser, setupLock] = await Promise.all([
      User.exists({}),
      SetupLock.exists({ _id: SETUP_LOCK_ID }),
    ]);
    return res.json({ success: true, setupRequired: !existingUser && !setupLock });
  } catch (err) {
    next(err);
  }
}

export async function signup(req, res, next) {
  try {
    const { name, email, password, workspaceName = 'Nexus AgencyOS' } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'A valid email is required' });
    }
    if (typeof workspaceName !== 'string' || !workspaceName.trim() || workspaceName.trim().length > 80) {
      return res.status(400).json({ success: false, message: 'Workspace name must be between 1 and 80 characters' });
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(400).json({ success: false, message: 'Password must be 8 or more characters and no more than 72 bytes' });
    }
    const normalizedEmail = email.toLowerCase().trim();
    if (await User.exists({})) {
      return res.status(403).json({ success: false, message: 'This workspace is already set up. Ask an account manager for access.' });
    }

    try {
      await SetupLock.create({ _id: SETUP_LOCK_ID });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(403).json({ success: false, message: 'Workspace setup is already in progress or complete.' });
      }
      throw err;
    }

    try {
      const passwordHash = await bcrypt.hash(password, 12);
      const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash, role: 'admin' });
      await WorkspaceSettings.findByIdAndUpdate('workspace', { $set: { workspaceName: workspaceName.trim() } }, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
      setAuthCookie(res, createAuthToken(user));
      recordAuthActivity(user, 'completed first admin setup');
      return res.status(201).json({ success: true, user: user.toJSON() });
    } catch (err) {
      await SetupLock.deleteOne({ _id: SETUP_LOCK_ID });
      if (err.code === 11000) return res.status(409).json({ success: false, message: 'An account with this email already exists' });
      next(err);
    }
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password, rememberMe = false } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+passwordHash +sessionVersion');
    if (!user || !user.active) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const shouldRemember = rememberMe === true;
    setAuthCookie(res, createAuthToken(user, { rememberMe: shouldRemember }), { rememberMe: shouldRemember });
    recordAuthActivity(user, 'signed in');

    return res.json({
      success: true,
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  return res.json({
    success: true,
    user: req.user.toJSON(),
  });
}

export async function updateProfile(req, res, next) {
  try {
    const { name } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }
    if (name.trim().length > 100) {
      return res.status(400).json({ success: false, message: 'Name must be 100 characters or fewer' });
    }

    req.user.name = name.trim();
    await req.user.save();
    return res.json({ success: true, user: req.user.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string') {
      return res.status(400).json({ success: false, message: 'Current and new passwords are required' });
    }
    if (newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(400).json({ success: false, message: 'New password must be 8 or more characters and no more than 72 bytes' });
    }

    const user = await User.findById(req.user._id).select('+passwordHash +sessionVersion');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.sessionVersion += 1;
    await user.save();
    await PasswordReset.deleteOne({ user: user._id });
    recordAuthActivity(user, 'changed password');
    setAuthCookie(res, createAuthToken(user));
    return res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

const RESET_RESPONSE = 'If an account matches that email, password reset instructions will be sent.';
const hashResetToken = (token) => createHash('sha256').update(token).digest('hex');

export async function forgotPassword(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.json({ success: true, message: RESET_RESPONSE });
    const user = await User.findOne({ email, active: true }).select('_id name email');
    const webhookUrl = process.env.PASSWORD_RESET_WEBHOOK_URL;
    const webhookSecret = process.env.PASSWORD_RESET_WEBHOOK_SECRET;
    const publicUrl = process.env.APP_PUBLIC_URL;
    if (!user || !webhookUrl || !webhookSecret || !publicUrl) return res.json({ success: true, message: RESET_RESPONSE });

    const webhook = new URL(webhookUrl);
    const appUrl = new URL(publicUrl);
    if ((process.env.NODE_ENV === 'production' && (webhook.protocol !== 'https:' || appUrl.protocol !== 'https:')) || !['http:', 'https:'].includes(webhook.protocol)) {
      return res.json({ success: true, message: RESET_RESPONSE });
    }
    const rawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await PasswordReset.deleteOne({ user: user._id });
    await PasswordReset.create({ _id: hashResetToken(rawToken), user: user._id, expiresAt });
    const resetUrl = new URL(`/reset-password/${encodeURIComponent(rawToken)}`, appUrl).toString();
    const delivery = await fetch(webhook, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${webhookSecret}` },
      body: JSON.stringify({ to: user.email, name: user.name, resetUrl, expiresAt: expiresAt.toISOString() }),
      signal: AbortSignal.timeout(5000),
    });
    if (!delivery.ok) await PasswordReset.deleteOne({ user: user._id, _id: hashResetToken(rawToken) });
    return res.json({ success: true, message: RESET_RESPONSE });
  } catch (err) {
    if (err.name === 'TypeError' || err.name === 'TimeoutError') return res.json({ success: true, message: RESET_RESPONSE });
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== 'string' || token.length < 32 || token.length > 128 || typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      return res.status(400).json({ success: false, message: 'A valid reset token and password of 8 or more characters are required' });
    }
    const reset = await PasswordReset.findOneAndUpdate(
      { _id: hashResetToken(token), usedAt: null, expiresAt: { $gt: new Date() } },
      { $set: { usedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!reset) return res.status(400).json({ success: false, message: 'This reset link is invalid or expired. Request a new one.' });
    const user = await User.findById(reset.user).select('+sessionVersion');
    if (!user || !user.active) return res.status(400).json({ success: false, message: 'This reset link is invalid or expired. Request a new one.' });
    user.passwordHash = await bcrypt.hash(password, 12);
    user.sessionVersion += 1;
    await user.save();
    await PasswordReset.deleteOne({ user: user._id });
    recordAuthActivity(user, 'reset password');
    return res.json({ success: true, message: 'Password updated. Sign in with your new password.' });
  } catch (err) { next(err); }
}

export async function logoutAll(req, res, next) {
  try {
    req.user.sessionVersion += 1;
    await req.user.save();
    clearAuthCookie(res);
    return res.json({ success: true, message: 'All sessions have been signed out' });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res) {
  const token = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '';
  try {
    const user = await resolveUserFromToken(token || getAuthCookie(req));
    recordAuthActivity(user, 'signed out');
  } catch { /* Always clear the browser cookie even after the session expires. */ }
  clearAuthCookie(res);
  return res.json({ success: true });
}
