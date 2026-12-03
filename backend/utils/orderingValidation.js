const mongoose = require('mongoose');
const crypto = require('node:crypto');
const AppError = require('./AppError');

const MAX_ORDER_ITEMS = 30;
const MAX_QUANTITY = 99;
const IDEMPOTENCY_KEY_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeOrderRequest(body, idempotencyKey) {
  if (!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey || '')) {
    throw new AppError('A valid UUID v4 Idempotency-Key header is required', 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AppError('Invalid order request', 400);
  const allowedFields = new Set(['items', 'customer', 'specialInstructions']);
  if (Object.keys(body).some((field) => !allowedFields.has(field))) {
    throw new AppError('Order request contains unsupported fields', 400);
  }
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_ORDER_ITEMS) {
    throw new AppError(`An order must contain 1 to ${MAX_ORDER_ITEMS} items`, 400);
  }
  const seen = new Set();
  const items = body.items.map((item) => {
    if (!item || !mongoose.Types.ObjectId.isValid(item.foodId)) throw new AppError('A valid food ID is required', 400);
    if (Object.keys(item).some((field) => !['foodId', 'quantity'].includes(field))) {
      throw new AppError('Order items may contain only foodId and quantity', 400);
    }
    const foodId = String(item.foodId);
    if (seen.has(foodId)) throw new AppError('Each food may appear only once in the order', 400);
    seen.add(foodId);
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) {
      throw new AppError(`Quantity must be an integer from 1 to ${MAX_QUANTITY}`, 400);
    }
    return { foodId, quantity: item.quantity };
  }).sort((a, b) => a.foodId.localeCompare(b.foodId));

  const customer = body.customer;
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) throw new AppError('Customer details are required', 400);
  if (Object.keys(customer).some((field) => !['name', 'phone', 'address', 'pinCode'].includes(field))) {
    throw new AppError('Customer details contain unsupported fields', 400);
  }
  const name = text(customer.name, 'Customer name', 2, 120);
  const phone = text(customer.phone, 'Phone number', 7, 20);
  if (!/^\+?[0-9][0-9 ()-]{5,18}[0-9]$/.test(phone)) throw new AppError('Enter a valid phone number', 400);
  const address = text(customer.address, 'Delivery address', 8, 500);
  const pinCode = typeof customer.pinCode === 'string' ? customer.pinCode.trim() : '';
  if (!/^\d{6}$/.test(pinCode)) throw new AppError('PIN code must contain exactly six digits', 400);
  const specialInstructions = body.specialInstructions === undefined
    ? ''
    : text(body.specialInstructions, 'Special instructions', 0, 500, true);

  return {
    items,
    customer: { name, phone, address, pinCode },
    specialInstructions,
    idempotencyKey,
  };
}

function text(value, label, min, max, allowEmpty = false) {
  if (typeof value !== 'string') throw new AppError(`${label} must be text`, 400);
  const trimmed = value.trim();
  if ((!allowEmpty && trimmed.length < min) || trimmed.length > max) {
    throw new AppError(`${label} must be ${min} to ${max} characters`, 400);
  }
  return trimmed;
}

function hashPayload(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function paiseFromRupees(value) {
  if (!Number.isFinite(value) || value < 0) throw new AppError('Invalid price configuration', 500);
  const paise = Math.round((value + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(paise)) throw new AppError('Price is outside the supported range', 400);
  return paise;
}

module.exports = { normalizeOrderRequest, hashPayload, paiseFromRupees, IDEMPOTENCY_KEY_PATTERN };
