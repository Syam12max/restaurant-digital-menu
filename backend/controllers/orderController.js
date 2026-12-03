const mongoose = require('mongoose');
const Order = require('../models/Order');
const Restaurant = require('../models/Restaurant');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const { normalizeOrderRequest } = require('../utils/orderingValidation');
const { createOrder, trackOrder } = require('../services/orderService');
const { STATUSES, isValidNextStatus } = require('../utils/orderLifecycle');

async function placeOrder(req, res, next) {
  try {
    const restaurant = await Restaurant.findOne({ menuSlug: 'menu' }).select('_id');
    if (!restaurant) throw new AppError('Restaurant menu is not configured', 503);
    const payload = normalizeOrderRequest(req.body, req.get('Idempotency-Key'));
    const created = await createOrder({ restaurantId: restaurant._id, payload });
    return success(res, created.replay ? 200 : 201, created.replay ? 'Original order retrieved' : 'Order confirmed', created.result);
  } catch (error) {
    next(error);
  }
}

async function publicTrackOrder(req, res, next) {
  try {
    if (!req.body || Object.keys(req.body).some((key) => key !== 'token')) {
      throw new AppError('Invalid tracking request', 400);
    }
    return success(res, 200, 'Order status retrieved', await trackOrder(req.body.token));
  } catch (error) {
    next(error);
  }
}

function parseDate(value, label) {
  if (value === undefined) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new AppError(`${label} must be a valid date`, 400);
  return date;
}

async function listOrders(req, res, next) {
  try {
    const filter = { restaurantId: req.admin.restaurantId };
    if (req.query.status !== undefined) {
      if (![...STATUSES, 'PENDING'].includes(req.query.status)) throw new AppError('Invalid order status filter', 400);
      filter.status = req.query.status;
    }
    const from = parseDate(req.query.from, 'from');
    const to = parseDate(req.query.to, 'to');
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = from;
      if (to) filter.createdAt.$lte = to;
      if (from && to && from > to) throw new AppError('from must be earlier than to', 400);
    }
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AppError('Invalid pagination values', 400);
    }
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Order.countDocuments(filter),
    ]);
    return success(res, 200, 'Orders retrieved', { orders, page, limit, total });
  } catch (error) {
    next(error);
  }
}

async function getOrder(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) throw new AppError('Invalid order identifier', 400);
    const order = await Order.findOne({ _id: req.params.orderId, restaurantId: req.admin.restaurantId });
    if (!order) throw new AppError('Order not found', 404);
    return success(res, 200, 'Order retrieved', { order });
  } catch (error) {
    next(error);
  }
}

async function advanceOrderStatus(req, res, next) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) throw new AppError('Invalid order identifier', 400);
    if (!req.body || typeof req.body.status !== 'string' || Object.keys(req.body).some((key) => key !== 'status')) {
      throw new AppError('A valid next status is required', 400);
    }
    const order = await Order.findOne({ _id: req.params.orderId, restaurantId: req.admin.restaurantId });
    if (!order) throw new AppError('Order not found', 404);
    if (order.schemaVersion !== 2) throw new AppError('Legacy orders are not part of the online ordering lifecycle', 409, [], 'LEGACY_ORDER_READ_ONLY');
    if (!isValidNextStatus(order.status, req.body.status)) {
      throw new AppError('Order status can advance only to the next lifecycle state', 409, [], 'INVALID_STATUS_TRANSITION');
    }
    const changedAt = new Date();
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, restaurantId: req.admin.restaurantId, schemaVersion: 2, status: order.status },
      { $set: { status: req.body.status }, $push: { statusHistory: { status: req.body.status, changedAt } } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw new AppError('Order changed concurrently. Reload and retry.', 409, [], 'ORDERING_CONFLICT');
    return success(res, 200, 'Order status advanced', { order: updated });
  } catch (error) {
    next(error);
  }
}

module.exports = { placeOrder, publicTrackOrder, listOrders, getOrder, advanceOrderStatus };
