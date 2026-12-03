const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { startReplicaSet } = require('./helpers/replicaSet');
const Restaurant = require('../models/Restaurant');
const Food = require('../models/Food');
const Category = require('../models/Category');
const ServiceablePin = require('../models/ServiceablePin');
const Order = require('../models/Order');
const { createOrder, trackOrder } = require('../services/orderService');
const { normalizeOrderRequest } = require('../utils/orderingValidation');
const { orderingVersionFilter } = require('../utils/orderingVersion');
const { advanceOrderStatus } = require('../controllers/orderController');

async function transition(orderId, restaurantId, status) {
  let response;
  let error;
  await advanceOrderStatus({
    params: { orderId: String(orderId) },
    admin: { restaurantId },
    body: { status },
  }, {
    status(code) { this.statusCode = code; return this; },
    json(body) { response = { statusCode: this.statusCode, body }; return this; },
  }, (nextError) => { error = nextError; });
  return { response, error };
}

test('ordering writes and retries are transactionally isolated on a local replica set', async (t) => {
  const replicaSet = await startReplicaSet();
  t.after(async () => {
    await replicaSet.stop();
    assert.equal(mongoose.connection.readyState, 0);
    delete process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION;
    delete process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V1;
    delete process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V2;
  });
  process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION = 'V1';
  process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V1 = crypto.randomBytes(32).toString('base64');

  await Promise.all([
    Restaurant.createCollection(), Food.createCollection(), Category.createCollection(),
    ServiceablePin.createCollection(), Order.createCollection(),
  ]);
  await Promise.all([ServiceablePin.createIndexes(), Order.createIndexes()]);

  const restaurant = await Restaurant.create({
    name: 'Transaction Test Restaurant', address: '1 Test Road', phone: '1234567890', openingHours: 'all day', acceptingOrders: true,
  });
  const category = await Category.create({ restaurantId: restaurant._id, name: 'Mains' });
  const food = await Food.create({
    restaurantId: restaurant._id, categoryId: category._id, name: 'Test curry', price: 125.5,
    isAvailable: true, foodType: 'VEG',
  });
  await ServiceablePin.create({ pinCode: '123456', deliveryChargePaise: 2500, minimumOrderPaise: 10000, estimatedDeliveryMinutes: 40 });
  const staleRestaurant = await Restaurant.findById(restaurant._id).select('+orderingVersion');
  const staleFood = await Food.findById(food._id).select('+orderingVersion');
  const stalePin = await ServiceablePin.findOne({ pinCode: '123456' }).select('+orderingVersion');

  const key = crypto.randomUUID();
  const payload = normalizeOrderRequest({
    items: [{ foodId: String(food._id), quantity: 2 }],
    customer: { name: 'Test Customer', phone: '9876543210', address: '12 Example Street', pinCode: '123456' },
    specialInstructions: '',
  }, key);
  const placed = await createOrder({ restaurantId: restaurant._id, payload });
  assert.equal(placed.replay, false);
  assert.equal(placed.result.status, 'CONFIRMED');
  assert.equal(placed.result.subtotalPaise, 25100);
  assert.equal(placed.result.deliveryChargePaise, 2500);
  assert.equal((await Restaurant.updateOne(orderingVersionFilter(staleRestaurant), { $set: { acceptingOrders: false }, $inc: { orderingVersion: 1 } })).matchedCount, 0);
  assert.equal((await Food.updateOne(orderingVersionFilter(staleFood), { $set: { price: 1 }, $inc: { orderingVersion: 1 } })).matchedCount, 0);
  assert.equal((await ServiceablePin.updateOne(orderingVersionFilter(stalePin), { $set: { isEnabled: false }, $inc: { orderingVersion: 1 } })).matchedCount, 0);

  const saved = await Order.findById(placed.result.orderId)
    .select('+trackingTokenHash +trackingTokenEncryption.algorithm +trackingTokenEncryption.keyVersion +trackingTokenEncryption.iv +trackingTokenEncryption.authTag +trackingTokenEncryption.ciphertext +idempotency.key +idempotency.payloadHash +idempotency.expiresAt');
  assert.ok(saved.trackingTokenHash);
  assert.equal(saved.trackingTokenEncryption.algorithm, 'aes-256-gcm');
  assert.equal(saved.trackingTokenEncryption.keyVersion, 'V1');
  assert.equal(saved.idempotency.key, key);
  assert.equal(saved.statusHistory[0].status, 'CONFIRMED');
  assert.equal(saved.items[0].foodType, 'VEG');
  assert.equal(saved.trackingTokenHash, crypto.createHash('sha256').update(placed.result.trackingToken).digest('hex'));

  process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V2 = crypto.randomBytes(32).toString('base64');
  process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION = 'V2';
  const replay = await createOrder({ restaurantId: restaurant._id, payload });
  assert.equal(replay.replay, true);
  assert.equal(replay.result.orderId, placed.result.orderId);
  assert.equal(replay.result.trackingToken, placed.result.trackingToken);
  process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION = 'V1';

  const publicTracking = await trackOrder(placed.result.trackingToken);
  assert.equal(publicTracking.status, 'CONFIRMED');
  assert.equal('customerPhone' in publicTracking, false);
  assert.equal('customerAddress' in publicTracking, false);
  assert.equal('trackingTokenHash' in publicTracking, false);

  const concurrentTransitions = await Promise.all([
    transition(saved._id, restaurant._id, 'PREPARING'),
    transition(saved._id, restaurant._id, 'PREPARING'),
  ]);
  assert.equal(concurrentTransitions.filter((item) => item.response?.statusCode === 200).length, 1);
  assert.equal(concurrentTransitions.filter((item) => item.error?.code === 'ORDERING_CONFLICT').length, 1);
  const updatedOrder = await Order.findById(saved._id);
  assert.equal(updatedOrder.status, 'PREPARING');
  assert.equal(updatedOrder.statusHistory.length, 2);
  assert.ok(updatedOrder.statusHistory[1].changedAt instanceof Date);
  const skipped = await transition(saved._id, restaurant._id, 'OUT_FOR_DELIVERY');
  assert.equal(skipped.error.code, 'INVALID_STATUS_TRANSITION');

  const legacyId = new mongoose.Types.ObjectId();
  await Order.collection.insertOne({
    _id: legacyId,
    restaurantId: restaurant._id,
    orderNumber: 'LEGACY-PENDING-1',
    customerName: 'Legacy Customer',
    customerPhone: '9876543210',
    items: [{ foodId: food._id, name: 'Historical dish', price: 50, quantity: 1, subtotal: 50 }],
    totalAmount: 50,
    status: 'PENDING',
    createdAt: new Date(),
    updatedAt: new Date(),
    __v: 0,
  });
  const legacy = await Order.findById(legacyId);
  assert.equal(legacy.status, 'PENDING');
  assert.equal(legacy.totalAmount, 50);
  assert.equal((await transition(legacyId, restaurant._id, 'CONFIRMED')).error.code, 'LEGACY_ORDER_READ_ONLY');
  assert.equal((await Order.collection.findOne({ _id: legacyId })).status, 'PENDING');

  const changedPayload = normalizeOrderRequest({
    items: [{ foodId: String(food._id), quantity: 1 }],
    customer: { name: 'Test Customer', phone: '9876543210', address: '12 Example Street', pinCode: '123456' },
  }, key);
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload: changedPayload }), { code: 'IDEMPOTENCY_CONFLICT' });

  await Order.updateOne({ _id: saved._id }, { $set: { 'idempotency.expiresAt': new Date(Date.now() - 1000) } });
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload }), { code: 'IDEMPOTENCY_KEY_EXPIRED' });
  assert.equal(await Order.countDocuments({ restaurantId: restaurant._id, schemaVersion: 2 }), 1);

  const retryPayload = normalizeOrderRequest({
    items: [{ foodId: String(food._id), quantity: 1 }],
    customer: { name: 'Other Customer', phone: '9876543210', address: '12 Example Street', pinCode: '123456' },
  }, crypto.randomUUID());
  await Restaurant.updateOne({ _id: restaurant._id }, { $set: { acceptingOrders: false }, $inc: { orderingVersion: 1 } });
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload: retryPayload }), { code: 'RESTAURANT_NOT_ACCEPTING_ORDERS' });
  await Restaurant.updateOne({ _id: restaurant._id }, { $set: { acceptingOrders: true }, $inc: { orderingVersion: 1 } });
  await Food.updateOne({ _id: food._id }, { $set: { isAvailable: false }, $inc: { orderingVersion: 1 } });
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload: retryPayload }), { code: 'FOOD_UNAVAILABLE' });
  await Food.updateOne({ _id: food._id }, { $set: { isAvailable: true }, $inc: { orderingVersion: 1 } });
  await ServiceablePin.updateOne({ pinCode: '123456' }, { $set: { isEnabled: false }, $inc: { orderingVersion: 1 } });
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload: retryPayload }), { code: 'PIN_NOT_SERVICEABLE' });
  await ServiceablePin.updateOne({ pinCode: '123456' }, { $set: { isEnabled: true, minimumOrderPaise: 999999 }, $inc: { orderingVersion: 1 } });
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload: retryPayload }), { code: 'MINIMUM_ORDER_NOT_MET' });
  await ServiceablePin.updateOne({ pinCode: '123456' }, { $set: { minimumOrderPaise: 0 }, $inc: { orderingVersion: 1 } });
  await Food.deleteOne({ _id: food._id });
  await assert.rejects(createOrder({ restaurantId: restaurant._id, payload: retryPayload }), { code: 'FOOD_NOT_FOUND' });
  assert.equal(await Order.countDocuments({ restaurantId: restaurant._id }), 2);
});

test('concurrent duplicate checkout creates one order and returns the same token', async (t) => {
  const replicaSet = await startReplicaSet();
  t.after(async () => {
    await replicaSet.stop();
    assert.equal(mongoose.connection.readyState, 0);
    delete process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION;
    delete process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V1;
    delete process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V2;
  });
  process.env.TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION = 'V1';
  process.env.TRACKING_TOKEN_ENCRYPTION_KEY_V1 = crypto.randomBytes(32).toString('base64');

  await Promise.all([
    Restaurant.createCollection(), Food.createCollection(), Category.createCollection(),
    ServiceablePin.createCollection(), Order.createCollection(),
  ]);
  await Promise.all([ServiceablePin.createIndexes(), Order.createIndexes()]);
  const restaurant = await Restaurant.create({ name: 'Concurrent Restaurant', address: '2 Test Road', phone: '1234567890', openingHours: 'all day', acceptingOrders: true });
  const category = await Category.create({ restaurantId: restaurant._id, name: 'Mains' });
  const food = await Food.create({ restaurantId: restaurant._id, categoryId: category._id, name: 'Rice', price: 50, isAvailable: true });
  await ServiceablePin.create({ pinCode: '654321', deliveryChargePaise: 0, minimumOrderPaise: 0, estimatedDeliveryMinutes: 30 });
  const payload = normalizeOrderRequest({
    items: [{ foodId: String(food._id), quantity: 1 }],
    customer: { name: 'Concurrent Customer', phone: '9876543210', address: '42 Test Street', pinCode: '654321' },
  }, crypto.randomUUID());

  const results = await Promise.all([
    createOrder({ restaurantId: restaurant._id, payload }),
    createOrder({ restaurantId: restaurant._id, payload }),
  ]);
  assert.equal(await Order.countDocuments({ restaurantId: restaurant._id }), 1);
  assert.equal(results[0].result.orderId, results[1].result.orderId);
  assert.equal(results[0].result.trackingToken, results[1].result.trackingToken);
});
