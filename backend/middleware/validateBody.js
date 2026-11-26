const AppError = require('../utils/AppError');

function validateBody(req, res, next) {
  if (req.body === undefined) req.body = {};
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return next(new AppError('Request body must be a JSON object', 400));
  }
  next();
}

module.exports = validateBody;
