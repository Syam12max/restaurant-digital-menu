const AppError = require('../utils/AppError');
const { isOriginAllowed } = require('../utils/origin');

function requireAllowedOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin || !isOriginAllowed(req, origin)) {
    return next(new AppError('A valid request origin is required', 403, [], 'ORIGIN_NOT_ALLOWED'));
  }
  return next();
}

module.exports = requireAllowedOrigin;
