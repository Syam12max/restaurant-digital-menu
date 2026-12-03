const mongoose = require('mongoose');

function errorHandler(error, req, res, next) {
  let statusCode = error.statusCode || 500;
  let message = statusCode >= 500 && !error.isOperational ? 'Internal server error' : error.message || 'Server error';

  if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON request body';
  }

  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
  }

  if (mongoose.connection.readyState !== 1 && statusCode >= 500) {
    statusCode = 503;
    message = 'Database is unavailable';
  }

  if (error.code === 11000) {
    statusCode = 409;
    message = 'A record with that value already exists';
  }

  if (statusCode >= 500 && !error.isOperational) {
    console.error('[api-error]', {
      name: error.name || 'Error',
      method: req.method,
      path: req.path,
      code: typeof error.code === 'string' ? error.code : undefined,
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(typeof error.code === 'string' ? { code: error.code } : {}),
    errors: error.errors
      ? Object.values(error.errors).map((item) => item.message)
      : [],
  });
}

module.exports = errorHandler;
