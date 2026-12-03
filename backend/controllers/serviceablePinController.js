const ServiceablePin = require('../models/ServiceablePin');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const { orderingVersionFilter } = require('../utils/orderingVersion');

const PIN_PATTERN = /^\d{6}$/;

function parsePinBody(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AppError('Delivery settings are required', 400);
  const supported = new Set(['pinCode', 'deliveryChargePaise', 'minimumOrderPaise', 'estimatedDeliveryMinutes', 'isEnabled']);
  if (Object.keys(body).some((key) => !supported.has(key))) throw new AppError('Unsupported delivery setting', 400);
  const data = {};
  if (!partial || body.deliveryChargePaise !== undefined) data.deliveryChargePaise = integer(body.deliveryChargePaise, 'Delivery charge', 0, 100000000);
  if (!partial || body.minimumOrderPaise !== undefined) data.minimumOrderPaise = integer(body.minimumOrderPaise, 'Minimum order', 0, 100000000);
  if (!partial || body.estimatedDeliveryMinutes !== undefined) data.estimatedDeliveryMinutes = integer(body.estimatedDeliveryMinutes, 'Estimated delivery time', 1, 1440);
  if (!partial || body.isEnabled !== undefined) {
    if (typeof body.isEnabled !== 'boolean') throw new AppError('isEnabled must be a boolean', 400);
    data.isEnabled = body.isEnabled;
  }
  return data;
}

function integer(value, label, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new AppError(`${label} must be a valid integer`, 400);
  return value;
}

async function requireUniquePinIndex() {
  try {
    const indexes = await ServiceablePin.collection.indexes();
    if (!indexes.some((item) => item.unique && item.key.pinCode === 1 && Object.keys(item.key).length === 1)) {
      throw new Error('Missing unique PIN index');
    }
  } catch {
    throw new AppError('Delivery PIN indexes are not ready', 503);
  }
}

async function lookupPin(req, res, next) {
  try {
    const { pinCode } = req.params;
    if (!PIN_PATTERN.test(pinCode)) throw new AppError('PIN code must contain exactly six digits', 400);
    const pin = await ServiceablePin.findOne({ pinCode, isEnabled: true })
      .select('pinCode deliveryChargePaise minimumOrderPaise estimatedDeliveryMinutes');
    return success(res, 200, pin ? 'Delivery is available' : 'Delivery is unavailable', {
      pinCode,
      serviceable: Boolean(pin),
      ...(pin ? {
        deliveryChargePaise: pin.deliveryChargePaise,
        minimumOrderPaise: pin.minimumOrderPaise,
        estimatedDeliveryMinutes: pin.estimatedDeliveryMinutes,
      } : {}),
    });
  } catch (error) {
    next(error);
  }
}

async function listPins(req, res, next) {
  try {
    const filter = {};
    if (req.query.isEnabled !== undefined) {
      if (!['true', 'false'].includes(req.query.isEnabled)) throw new AppError('isEnabled must be true or false', 400);
      filter.isEnabled = req.query.isEnabled === 'true';
    }
    const pins = await ServiceablePin.find(filter).sort({ pinCode: 1 });
    return success(res, 200, 'Delivery PINs retrieved', { pins });
  } catch (error) {
    next(error);
  }
}

async function createPin(req, res, next) {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new AppError('Delivery settings are required', 400);
    const { pinCode } = req.body;
    if (typeof pinCode !== 'string' || !PIN_PATTERN.test(pinCode)) throw new AppError('PIN code must contain exactly six digits', 400);
    await requireUniquePinIndex();
    const pin = await ServiceablePin.create({ pinCode, ...parsePinBody(req.body) });
    return success(res, 201, 'Delivery PIN created', { pin });
  } catch (error) {
    next(error);
  }
}

async function updatePin(req, res, next) {
  try {
    const updates = parsePinBody(req.body, true);
    if (!Object.keys(updates).length) throw new AppError('At least one delivery setting is required', 400);
    const pin = await ServiceablePin.findById(req.params.pinId).select('+orderingVersion');
    if (!pin) throw new AppError('Delivery PIN not found', 404);
    const updated = await ServiceablePin.findOneAndUpdate(
      orderingVersionFilter(pin),
      { $set: updates, $inc: { orderingVersion: 1 } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw new AppError('Delivery PIN changed concurrently. Reload and retry.', 409, [], 'ORDERING_CONFLICT');
    return success(res, 200, 'Delivery PIN updated', { pin: updated });
  } catch (error) {
    next(error);
  }
}

module.exports = { lookupPin, listPins, createPin, updatePin };
