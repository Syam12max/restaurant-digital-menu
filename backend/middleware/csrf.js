const crypto = require('crypto');
const AppError = require('../utils/AppError');
const { CSRF_COOKIE, setCsrfCookie } = require('../config/authCookies');
const { isOriginAllowed } = require('../utils/origin');

function issueToken(req, res, next) {
  const existingToken = req.cookies?.[CSRF_COOKIE];
  const token = typeof existingToken === 'string' && /^[a-f0-9]{64}$/.test(existingToken)
    ? existingToken
    : crypto.randomBytes(32).toString('hex');
  if (token !== existingToken) setCsrfCookie(res, token);
  res.json({ success: true, message: 'CSRF token issued', data: { csrfToken: token } });
}

function protectCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const origin = req.get('origin');
  // Accept the request's own (same-origin) requests and any origin that matches
  // the normalized FRONTEND_URL / PUBLIC_MENU_URL origins. Foreign origins are
  // still rejected. Comparison is by origin (scheme + host), so an env value
  // carrying a path or trailing slash no longer blocks legitimate requests.
  if (origin && !isOriginAllowed(req, origin)) {
    return next(new AppError('Request origin is not allowed', 403));
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken) {
    const error = new AppError('CSRF token required', 403);
    error.code = 'CSRF_TOKEN_REQUIRED';
    return next(error);
  }

  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  if (cookieBuffer.length !== headerBuffer.length || !crypto.timingSafeEqual(cookieBuffer, headerBuffer)) {
    const error = new AppError('Invalid CSRF token', 403);
    error.code = 'CSRF_TOKEN_INVALID';
    return next(error);
  }
  next();
}

module.exports = { issueToken, protectCsrf };
