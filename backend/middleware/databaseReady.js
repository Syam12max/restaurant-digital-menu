const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

function databaseReady(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return next(new AppError('Database is unavailable', 503));
  }
  next();
}

module.exports = databaseReady;
