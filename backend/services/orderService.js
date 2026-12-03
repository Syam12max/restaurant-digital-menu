const crypto = require('node:crypto');
const mongoose = require('mongoose');
const Restaurant = require('../models/Restaurant');
const Food = require('../models/Food');
const Order = require('../models/Order');
const ServiceablePin = require('../models/ServiceablePin');
const AppError = require('../utils/AppError');
const { createTrackingToken, decryptTrackingToken } = require('../utils/trackingToken');
const { hashPayload, paiseFromRupees } = require('../utils/orderingValidation');
const { orderingVersionFilter } = require('../utils/orderingVersion');

const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_TRANSACTION_ATTEMPTS = 3;

class SourceChangedError extends Error {}

function assertWriteMatched(result) {
  if (result.matchedCount !== 1) throw new SourceChangedError('Order source changed during validation');
}

function publicOrderResult(order, token) {
  return {
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    status: order.status,
    items: order.items.map(({ name, quantity, unitPricePaise, lineTotalPaise, foodType }) => ({
      name, quantity, unitPricePaise, lineTotalPaise, foodType,
    })),
    subtotalPaise: order.subtotalPaise,
    deliveryChargePaise: order.deliveryChargePaise,
    totalPaise: order.totalPaise,
    trackingToken: token,
    createdAt: order.createdAt,
  };
}

async function assertRequiredIndexes() {
  let indexes;
  try {
    indexes = await Order.collection.indexes();
  } catch {
    throw new AppError('Ordering indexes are not ready', 503);
  }
  const has = (keys, unique) => indexes.some((index) =>
    JSON.stringify(Object.entries(index.key)) === JSON.stringify(keys) && (!unique || index.unique === true));
  if (!has([['_id', 1]]) ||
      !has([['trackingTokenHash', 1]], true) ||
      !has([['restaurantId', 1], ['idempotency.key', 1]], true)) {
    throw new AppError('Ordering indexes are not ready', 503);
  }
  try {
    const pinIndexes = await ServiceablePin.collection.indexes();
    if (!pinIndexes.some((index) => index.unique === true && index.key.pinCode === 1 && Object.keys(index.key).length === 1)) {
      throw new Error('Missing unique PIN index');
    }
  } catch {
    throw new AppError('Delivery PIN indexes are not ready', 503);
  }
}

async function assertTransactionTopology() {
  let hello;
  try {
    hello = await mongoose.connection.db.admin().command({ hello: 1 });
  } catch {
    throw new AppError('Online ordering requires a transaction-capable MongoDB replica set', 503);
  }
  if (!hello.setName && !hello.msg?.includes('isdbgrid')) {
    throw new AppError('Online ordering requires a transaction-capable MongoDB replica set', 503);
  }
}

async function findIdempotentOrder(restaurantId, key, payloadHash) {
  const order = await Order.findOne({ restaurantId, 'idempotency.key': key })
    .select('+idempotency.key +idempotency.payloadHash +idempotency.createdAt +idempotency.expiresAt +trackingTokenEncryption.algorithm +trackingTokenEncryption.keyVersion +trackingTokenEncryption.iv +trackingTokenEncryption.authTag +trackingTokenEncryption.ciphertext');
  if (!order) return null;
  if (order.idempotency.payloadHash !== payloadHash) {
    throw new AppError('Idempotency key was already used with a different order', 409, [], 'IDEMPOTENCY_CONFLICT');
  }
  if (order.idempotency.expiresAt <= new Date()) {
    throw new AppError('Idempotency key has expired; submit a new checkout attempt', 409, [], 'IDEMPOTENCY_KEY_EXPIRED');
  }
  if (order.schemaVersion !== 2 || !order.trackingTokenEncryption?.ciphertext) {
    throw new AppError('Original order confirmation cannot be recovered', 503);
  }
  return publicOrderResult(order, decryptTrackingToken(order.trackingTokenEncryption));
}

async function createOrder({ restaurantId, payload }) {
  await assertTransactionTopology();
  await assertRequiredIndexes();
  const payloadHash = hashPayload({
    items: payload.items,
    customer: payload.customer,
    specialInstructions: payload.specialInstructions,
  });
  const existing = await findIdempotentOrder(restaurantId, payload.idempotencyKey, payloadHash);
  if (existing) return { result: existing, replay: true };

  const tokenData = createTrackingToken();
  const orderId = new mongoose.Types.ObjectId();
  const orderNumber = `DF-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const createdAt = new Date();
  let result;

  for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const duplicate = await Order.findOne({ restaurantId, 'idempotency.key': payload.idempotencyKey })
          .select('+idempotency.key +idempotency.payloadHash +idempotency.expiresAt +trackingTokenEncryption.algorithm +trackingTokenEncryption.keyVersion +trackingTokenEncryption.iv +trackingTokenEncryption.authTag +trackingTokenEncryption.ciphertext')
          .session(session);
        if (duplicate) {
          if (duplicate.idempotency.payloadHash !== payloadHash) {
            throw new AppError('Idempotency key was already used with a different order', 409, [], 'IDEMPOTENCY_CONFLICT');
          }
          if (duplicate.idempotency.expiresAt <= new Date()) {
            throw new AppError('Idempotency key has expired; submit a new checkout attempt', 409, [], 'IDEMPOTENCY_KEY_EXPIRED');
          }
          result = { result: publicOrderResult(duplicate, decryptTrackingToken(duplicate.trackingTokenEncryption)), replay: true };
          return;
        }

        const restaurant = await Restaurant.findById(restaurantId).select('+orderingVersion').session(session);
        if (!restaurant || restaurant.acceptingOrders !== true) {
          throw new AppError('Restaurant is not accepting orders', 409, [], 'RESTAURANT_NOT_ACCEPTING_ORDERS');
        }
        const pin = await ServiceablePin.findOne({ pinCode: payload.customer.pinCode, isEnabled: true })
          .select('+orderingVersion').session(session);
        if (!pin) throw new AppError('Delivery is unavailable for this PIN code', 400, [], 'PIN_NOT_SERVICEABLE');

        const ids = payload.items.map((item) => new mongoose.Types.ObjectId(item.foodId));
        const foods = await Food.find({ _id: { $in: ids }, restaurantId }).select('+orderingVersion').session(session);
        if (foods.length !== ids.length) throw new AppError('One or more foods are no longer available', 409, [], 'FOOD_NOT_FOUND');
        const foodById = new Map(foods.map((food) => [String(food._id), food]));
        for (const food of foods) {
          if (!food.isAvailable) throw new AppError(`${food.name} is unavailable`, 409, [], 'FOOD_UNAVAILABLE');
        }

        const snapshots = payload.items.map(({ foodId, quantity }) => {
          const food = foodById.get(foodId);
          const unitPricePaise = paiseFromRupees(food.price);
          return {
            foodId: food._id,
            name: food.name,
            unitPricePaise,
            quantity,
            lineTotalPaise: unitPricePaise * quantity,
            foodType: food.foodType || null,
            imageUrl: food.imageUrl || '',
          };
        });
        const subtotalPaise = snapshots.reduce((sum, item) => sum + item.lineTotalPaise, 0);
        if (subtotalPaise < pin.minimumOrderPaise) {
          throw new AppError('Order subtotal does not meet the minimum for this PIN code', 400, [], 'MINIMUM_ORDER_NOT_MET');
        }
        const deliveryChargePaise = pin.deliveryChargePaise;
        const totalPaise = subtotalPaise + deliveryChargePaise;
        if (![subtotalPaise, totalPaise].every(Number.isSafeInteger)) throw new AppError('Order total is outside the supported range', 400);

        assertWriteMatched(await Restaurant.updateOne(orderingVersionFilter(restaurant, { acceptingOrders: true }), { $inc: { orderingVersion: 1 } }, { session, timestamps: false }));
        assertWriteMatched(await ServiceablePin.updateOne(orderingVersionFilter(pin, { isEnabled: true }), { $inc: { orderingVersion: 1 } }, { session, timestamps: false }));
        for (const food of foods.slice().sort((a, b) => String(a._id).localeCompare(String(b._id)))) {
          assertWriteMatched(await Food.updateOne(
            orderingVersionFilter(food, { restaurantId, isAvailable: true }),
            { $inc: { orderingVersion: 1 } },
            { session, timestamps: false }
          ));
        }

        const order = new Order({
          _id: orderId,
          schemaVersion: 2,
          restaurantId,
          orderNumber,
          customerName: payload.customer.name,
          customerPhone: payload.customer.phone,
          customerAddress: payload.customer.address,
          deliveryPinCode: payload.customer.pinCode,
          specialInstructions: payload.specialInstructions,
          items: snapshots,
          subtotalPaise,
          deliveryChargePaise,
          totalPaise,
          status: 'CONFIRMED',
          statusHistory: [{ status: 'CONFIRMED', changedAt: createdAt }],
          trackingTokenHash: tokenData.hash,
          trackingTokenEncryption: tokenData.encrypted,
          idempotency: {
            key: payload.idempotencyKey,
            payloadHash,
            createdAt,
            expiresAt: new Date(createdAt.getTime() + IDEMPOTENCY_WINDOW_MS),
          },
          createdAt,
          updatedAt: createdAt,
        });
        await order.save({ session });
        result = { result: publicOrderResult(order, tokenData.token), replay: false };
      }, {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      });
      return result;
    } catch (error) {
      if (error instanceof SourceChangedError && attempt < MAX_TRANSACTION_ATTEMPTS) continue;
      if (error instanceof SourceChangedError || error.hasErrorLabel?.('TransientTransactionError') || error.code === 112) {
        throw new AppError('Menu configuration changed during checkout. Please retry.', 409, [], 'ORDERING_CONFLICT');
      }
      if (error?.code === 11000) {
        const replay = await findIdempotentOrder(restaurantId, payload.idempotencyKey, payloadHash);
        if (replay) return { result: replay, replay: true };
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }
  throw new AppError('Menu configuration changed during checkout. Please retry.', 409, [], 'ORDERING_CONFLICT');
}

async function trackOrder(token) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 128) {
    throw new AppError('Order was not found', 404, [], 'ORDER_NOT_FOUND');
  }
  const hash = crypto.createHash('sha256').update(token, 'utf8').digest('hex');
  const order = await Order.findOne({ trackingTokenHash: hash })
    .select('orderNumber status statusHistory items.name items.quantity items.foodType subtotalPaise deliveryChargePaise totalPaise createdAt');
  if (!order) throw new AppError('Order was not found', 404, [], 'ORDER_NOT_FOUND');
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    statusHistory: order.statusHistory,
    items: order.items.map(({ name, quantity, foodType }) => ({ name, quantity, foodType })),
    subtotalPaise: order.subtotalPaise,
    deliveryChargePaise: order.deliveryChargePaise,
    totalPaise: order.totalPaise,
    createdAt: order.createdAt,
  };
}

module.exports = { createOrder, trackOrder, assertTransactionTopology, IDEMPOTENCY_WINDOW_MS, MAX_TRANSACTION_ATTEMPTS };
