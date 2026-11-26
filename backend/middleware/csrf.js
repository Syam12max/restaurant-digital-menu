const crypto = require('crypto');
const AppError = require('../utils/AppError');
const { CSRF_COOKIE, setCsrfCookie } = require('../config/authCookies');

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
  const expectedOrigin = process.env.FRONTEND_URL;
  if (origin && expectedOrigin && origin !== expectedOrigin) {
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
