import jwt from 'jsonwebtoken';

const COOKIE_NAME = 'nexus_token';

function cookieOptions(rememberMe = false) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(rememberMe ? { maxAge: 30 * 24 * 60 * 60 * 1000 } : {}),
  };
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    const error = new Error('JWT_SECRET must be configured with at least 32 characters');
    error.status = 500;
    throw error;
  }
  return secret;
}

export function createAuthToken(user, { rememberMe = false } = {}) {
  return jwt.sign(
    { id: user._id, role: user.role, sessionVersion: user.sessionVersion || 0 },
    getJwtSecret(),
    { expiresIn: rememberMe ? '30d' : (process.env.JWT_EXPIRES_IN || '7d'), algorithm: 'HS256' }
  );
}

export function setAuthCookie(res, token, { rememberMe = false } = {}) {
  res.cookie(COOKIE_NAME, token, cookieOptions(rememberMe));
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

export function getAuthCookie(req) {
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== 'string') return '';

  const cookie = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  return cookie ? decodeURIComponent(cookie.slice(COOKIE_NAME.length + 1)) : '';
}
