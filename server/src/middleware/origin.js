const DEFAULT_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

export function getAllowedOrigins() {
  const configured = process.env.CORS_ORIGINS;
  const origins = configured
    ? configured.split(',').map((origin) => origin.trim()).filter(Boolean)
    : DEFAULT_ORIGINS;
  return new Set(origins);
}

export function validateRequestOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin || ['GET', 'HEAD', 'OPTIONS'].includes(req.method) || getAllowedOrigins().has(origin)) {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Request origin is not allowed' });
}
