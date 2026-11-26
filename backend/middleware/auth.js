const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const AppError = require('../utils/AppError');
const { SESSION_COOKIE } = require('../config/authCookies');

async function protect(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) {
    return next(new AppError('Authentication required', 401));
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return next(new AppError('Invalid or expired authentication token', 401));
  }

  try {
    const admin = await Admin.findById(payload.adminId).select('name email restaurantId +authVersion');
    if (!admin || admin.authVersion !== payload.authVersion ||
      String(admin.restaurantId) !== String(payload.restaurantId)) {
      return next(new AppError('Session is no longer valid', 401));
    }
    req.admin = payload;
    req.adminRecord = admin;
    return next();
  } catch (error) {
    if (error.statusCode) return next(error);
    next(error);
  }
}

module.exports = protect;
