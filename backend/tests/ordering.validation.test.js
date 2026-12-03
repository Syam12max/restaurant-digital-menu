const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { normalizeOrderRequest, paiseFromRupees } = require('../utils/orderingValidation');
const { isValidNextStatus } = require('../utils/orderLifecycle');

const foodId = '64b000000000000000000001';
const customer = { name: 'Test Customer', phone: '9876543210', address: '12 Test Street', pinCode: '123456' };

test('order request validation rejects client-supplied price fields and malformed checkout data', () => {
  assert.throws(() => normalizeOrderRequest({ items: [{ foodId, quantity: 1, price: 1 }], customer }, crypto.randomUUID()), /only foodId and quantity/i);
  assert.throws(() => normalizeOrderRequest({ items: [{ foodId, quantity: 1 }], customer, totalPaise: 1 }, crypto.randomUUID()), /unsupported fields/i);
  assert.throws(() => normalizeOrderRequest({ items: [{ foodId, quantity: 1 }], customer: { ...customer, total: 1 } }, crypto.randomUUID()), /unsupported fields/i);
  assert.throws(() => normalizeOrderRequest({ items: [{ foodId, quantity: 0 }], customer }, crypto.randomUUID()), /quantity/i);
  assert.throws(() => normalizeOrderRequest({ items: [{ foodId, quantity: 1 }], customer: { ...customer, pinCode: '12345' } }, crypto.randomUUID()), /six digits/i);
});

test('paise conversion rounds rupee inputs to the nearest integer paise', () => {
  assert.equal(paiseFromRupees(12.34), 1234);
  assert.equal(paiseFromRupees(0), 0);
});

test('new-order lifecycle accepts only adjacent forward transitions', () => {
  assert.equal(isValidNextStatus('CONFIRMED', 'PREPARING'), true);
  assert.equal(isValidNextStatus('PREPARING', 'READY'), true);
  assert.equal(isValidNextStatus('CONFIRMED', 'READY'), false);
  assert.equal(isValidNextStatus('READY', 'PREPARING'), false);
  assert.equal(isValidNextStatus('DELIVERED', 'CONFIRMED'), false);
  assert.equal(isValidNextStatus('PENDING', 'CONFIRMED'), false);
});
