const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const { setSessionCookie, clearAuthCookies } = require('../config/authCookies');

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (typeof email !== 'string' || typeof password !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password) {
      throw new AppError('Email and password are required', 400);
    }

    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new AppError('Authentication is not configured securely', 503);
    }

    const admin = await Admin.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash +authVersion');
    if (!admin) {
      throw new AppError('Invalid email or password', 401);
    }

    const matches = await bcrypt.compare(password, admin.passwordHash);
    if (!matches) {
      throw new AppError('Invalid email or password', 401);
    }

    const token = jwt.sign(
      {
        adminId: admin._id,
        restaurantId: admin.restaurantId,
        authVersion: admin.authVersion,
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    setSessionCookie(res, token);
    return success(res, 200, 'Login successful', {
      admin: { id: admin._id, name: admin.name, email: admin.email },
    });
  } catch (error) {
    next(error);
  }
}

async function me(req, res, next) {
  try {
    const admin = req.adminRecord;
    if (!admin) {
      throw new AppError('Administrator not found', 404);
    }
    return success(res, 200, 'Authenticated administrator', {
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        restaurantId: admin.restaurantId,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    await Admin.updateOne({ _id: req.admin.adminId }, { $inc: { authVersion: 1 } });
    clearAuthCookies(res);
    return success(res, 200, 'Logout successful', {});
  } catch (error) {
    next(error);
  }
}

module.exports = { login, me, logout };
