import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { getAuthCookie, getJwtSecret } from '../config/auth.js';

/**
 * Resolve and return the User document for a raw JWT token.
 */
export async function resolveUserFromToken(token) {
  const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  const user = await User.findById(decoded.id).select('+sessionVersion');
  if (!user || !user.active || (decoded.sessionVersion ?? 0) !== (user.sessionVersion || 0)) {
    const err = new Error('User account no longer exists');
    err.status = 401;
    throw err;
  }
  return user;
}

/**
 * Verify an HttpOnly session cookie or a Bearer token and attach req.user.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookieToken = getAuthCookie(req);
    const token = headerToken || cookieToken;

    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication token required' });
    }

    req.user = await resolveUserFromToken(token);
    next();
  } catch (err) {
    const status = err.status === 500 ? 500 : 401;
    const message = status === 500 ? err.message : 'Invalid or expired authentication token';
    return res.status(status).json({ success: false, message });
  }
}
