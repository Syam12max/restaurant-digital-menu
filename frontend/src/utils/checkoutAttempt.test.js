import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCheckoutAttemptManager,
  CHECKOUT_ATTEMPT_STORAGE_KEY,
  CHECKOUT_ATTEMPT_WINDOW_MS,
} from './checkoutAttempt.js';

const payload = {
  items: [{ foodId: 'food-b', quantity: 1 }, { foodId: 'food-a', quantity: 2 }],
  customer: { name: 'Test Customer', phone: '9876543210', address: '12 Example Road', pinCode: '123456' },
  specialInstructions: '',
};

function testKey(number = 1) {
  return `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;
}

function memoryStorage(initial = null) {
  const values = new Map(initial ? [[CHECKOUT_ATTEMPT_STORAGE_KEY, initial]] : []);
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
    values,
  };
}

function memoryHistory(state = {}) {
  return {
    state,
    replaceState(nextState) { this.state = nextState; },
  };
}

test('sessionStorage unavailable keeps one idempotency key in page memory', () => {
  let generated = 0;
  const history = memoryHistory();
  const manager = createCheckoutAttemptManager({ storage: null, history, createKey: () => testKey(++generated) });

  const first = manager.getOrCreate(payload);
  const retry = manager.getOrCreate(payload);

  assert.equal(first.key, testKey(1));
  assert.equal(retry.key, first.key);
  assert.equal(generated, 1);
  assert.equal(history.state.__dineflowCheckoutAttemptStarted, testKey(1));
});

test('sessionStorage read and write errors preserve the key in memory and mark reload recovery', () => {
  const history = memoryHistory();
  const storage = {
    getItem() { throw new Error('storage read blocked'); },
    setItem() { throw new Error('storage quota blocked'); },
    removeItem() { throw new Error('storage unavailable'); },
  };
  const manager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(2) });

  assert.equal(manager.getOrCreate(payload).key, testKey(2));
  assert.equal(manager.getOrCreate(payload).key, testKey(2));
  assert.equal(history.state.__dineflowCheckoutAttemptStarted, testKey(2));

  const afterReload = createCheckoutAttemptManager({ storage, history, createKey: () => 'must-not-be-used' });
  assert.equal(afterReload.needsVerification, true);
  assert.equal(afterReload.cleanupFailed, true);
  assert.throws(() => afterReload.getOrCreate(payload), { code: 'CHECKOUT_ATTEMPT_EXPIRED' });
});

test('does not send a new attempt when neither session storage nor the reload marker can be persisted', () => {
  const history = {
    state: {},
    replaceState() { throw new Error('history state unavailable'); },
  };
  const manager = createCheckoutAttemptManager({ storage: null, history, createKey: () => testKey(3) });

  assert.throws(() => manager.getOrCreate(payload), { code: 'CHECKOUT_RECOVERY_UNAVAILABLE' });
  assert.equal(manager.hasAttempt, true);
});

test('timeout after server-side creation retries with the original key and does not duplicate the order', async () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  const manager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(4) });
  const ordersByKey = new Map();
  let requestCount = 0;

  async function fakeOrderApi(requestPayload, idempotencyKey) {
    requestCount += 1;
    let order = ordersByKey.get(idempotencyKey);
    if (!order) {
      order = { id: 'order-1', payload: requestPayload };
      ordersByKey.set(idempotencyKey, order);
    }
    if (requestCount === 1) throw new Error('request timed out after commit');
    assert.deepEqual(order.payload, requestPayload);
    return order;
  }

  const initialAttempt = manager.getOrCreate(payload);
  await assert.rejects(fakeOrderApi(initialAttempt.payload, initialAttempt.key), /timed out/);
  const retryAttempt = manager.getOrCreate(payload);
  const recoveredOrder = await fakeOrderApi(retryAttempt.payload, retryAttempt.key);

  assert.equal(retryAttempt.key, initialAttempt.key);
  assert.equal(recoveredOrder.id, 'order-1');
  assert.equal(requestCount, 2);
  assert.equal(ordersByKey.size, 1);
});

test('stored retry restores the original key and payload after reload', () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  const firstManager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(5) });
  const first = firstManager.getOrCreate(payload);

  const reloadedManager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(6) });
  const retry = reloadedManager.getOrCreate(payload);

  assert.equal(reloadedManager.needsVerification, false);
  assert.equal(retry.key, first.key);
  assert.deepEqual(retry.payload, first.payload);
});

test('legacy key without a stored payload requires verification instead of generating a replacement', () => {
  const storage = memoryStorage();
  storage.values.set('dineflow-checkout-idempotency', 'legacy-attempt-key');
  let generated = 0;
  const manager = createCheckoutAttemptManager({ storage, history: memoryHistory(), createKey: () => `new-${++generated}` });

  assert.equal(manager.needsVerification, true);
  assert.throws(() => manager.getOrCreate(payload), { code: 'CHECKOUT_ATTEMPT_EXPIRED' });
  assert.equal(generated, 0);
});

test('new key requires deliberate verified recovery and is never automatic', () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  let generated = 0;
  const manager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(++generated) });
  const first = manager.getOrCreate(payload);

  assert.throws(() => manager.startNewAttempt({ verifiedNoOrder: false }), { code: 'CHECKOUT_VERIFICATION_REQUIRED' });
  assert.equal(manager.getOrCreate(payload).key, first.key);
  manager.startNewAttempt({ verifiedNoOrder: true });
  assert.equal(manager.getOrCreate(payload).key, testKey(2));
  assert.equal(generated, 2);
});

test('failed removal prevents replacing an existing attempt with a new key', () => {
  const baseStorage = memoryStorage();
  const storage = {
    getItem: baseStorage.getItem.bind(baseStorage),
    setItem() { throw new Error('session storage write failed'); },
    removeItem() { throw new Error('session storage remove failed'); },
  };
  const history = memoryHistory();
  // Seed an older persisted request, then simulate storage cleanup/write
  // failures during an explicitly verified new attempt.
  const seed = createCheckoutAttemptManager({ storage: baseStorage, history, createKey: () => testKey(7) });
  seed.getOrCreate(payload);
  const manager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(8) });
  assert.throws(() => manager.startNewAttempt({ verifiedNoOrder: true }), { code: 'CHECKOUT_STORAGE_CLEANUP_FAILED' });
  assert.equal(manager.getOrCreate(payload).key, testKey(7));

  const afterReload = createCheckoutAttemptManager({ storage: baseStorage, history });
  assert.equal(afterReload.needsVerification, false);
  assert.equal(afterReload.getOrCreate(payload).key, testKey(7));
});

test('attempt remains retryable just before 24 hours and expires exactly at the boundary', () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  const createdAt = 1_700_000_000_000;
  const manager = createCheckoutAttemptManager({ storage, history, now: () => createdAt, createKey: () => testKey(9) });
  manager.getOrCreate(payload);

  assert.equal(manager.expireIfNeeded(createdAt + CHECKOUT_ATTEMPT_WINDOW_MS - 1), false);
  assert.equal(manager.hasAttempt, true);
  assert.equal(manager.expireIfNeeded(createdAt + CHECKOUT_ATTEMPT_WINDOW_MS), true);
  assert.equal(manager.hasAttempt, false);
  assert.equal(manager.needsVerification, true);
  assert.throws(() => manager.getOrCreate(payload), { code: 'CHECKOUT_ATTEMPT_EXPIRED' });
});

test('expiry replaces the customer payload with a PII-free recovery marker', () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  const createdAt = 1_700_000_000_000;
  const manager = createCheckoutAttemptManager({ storage, history, now: () => createdAt, createKey: () => testKey(10) });
  manager.getOrCreate(payload);
  manager.expireIfNeeded(createdAt + CHECKOUT_ATTEMPT_WINDOW_MS);

  const persisted = storage.values.get(CHECKOUT_ATTEMPT_STORAGE_KEY);
  const marker = JSON.parse(persisted);
  assert.deepEqual(marker, { version: 1, key: testKey(10), createdAt, expired: true });
  for (const privateValue of ['Test Customer', '9876543210', '12 Example Road', 'specialInstructions']) {
    assert.equal(persisted.includes(privateValue), false);
  }
  assert.equal(history.state.__dineflowCheckoutAttemptStarted, testKey(10));
});

test('invalid timestamps and corrupted records require verification and discard payload data', () => {
  const createdAt = 1_700_000_000_000;
  const invalidRecords = [
    JSON.stringify({ version: 1, key: 'bad-time', createdAt: 'yesterday', payload }),
    JSON.stringify({ version: 1, key: 'missing-time', payload }),
    JSON.stringify({ version: 1, key: 'future-time', createdAt: createdAt + 1000, payload }),
    '{corrupt customer payload',
  ];

  for (const stored of invalidRecords) {
    const storage = memoryStorage(stored);
    const history = memoryHistory();
    const manager = createCheckoutAttemptManager({ storage, history, now: () => createdAt, createKey: () => 'must-not-be-used' });
    assert.equal(manager.needsVerification, true);
    assert.equal(manager.expired, true);
    assert.throws(() => manager.getOrCreate(payload), { code: 'CHECKOUT_ATTEMPT_EXPIRED' });
    assert.equal(JSON.parse(storage.values.get(CHECKOUT_ATTEMPT_STORAGE_KEY)).expired, true);
    assert.equal(JSON.stringify(storage.values.get(CHECKOUT_ATTEMPT_STORAGE_KEY)).includes('9876543210'), false);
  }

  const expiredWithPii = memoryStorage(JSON.stringify({
    version: 1,
    key: testKey(11),
    createdAt,
    expired: true,
    payload,
  }));
  const expiredManager = createCheckoutAttemptManager({ storage: expiredWithPii, history: memoryHistory(), now: () => createdAt + 1 });
  const sanitizedMarker = expiredWithPii.values.get(CHECKOUT_ATTEMPT_STORAGE_KEY);
  assert.equal(sanitizedMarker.includes('9876543210'), false);
  assert.deepEqual(JSON.parse(sanitizedMarker), { version: 1, key: testKey(11), createdAt, expired: true });
  assert.equal(expiredManager.needsVerification, true);

  const malformedMarkerStorage = memoryStorage(JSON.stringify({ version: 1, key: '9876543210', createdAt, expired: true }));
  createCheckoutAttemptManager({ storage: malformedMarkerStorage, history: memoryHistory(), now: () => createdAt + 1 });
  const scrubbedMarker = malformedMarkerStorage.values.get(CHECKOUT_ATTEMPT_STORAGE_KEY);
  assert.equal(scrubbedMarker.includes('9876543210'), false);
  assert.equal(JSON.parse(scrubbedMarker).key, 'NEEDS_VERIFICATION');
});

test('expired recovery blocks new attempts until customer verifies and storage cleanup succeeds', () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  const createdAt = 1_700_000_000_000;
  let currentTime = createdAt;
  let generated = 0;
  const manager = createCheckoutAttemptManager({ storage, history, now: () => currentTime, createKey: () => testKey(++generated) });
  manager.getOrCreate(payload);
  currentTime = createdAt + CHECKOUT_ATTEMPT_WINDOW_MS;
  manager.expireIfNeeded(currentTime);
  assert.throws(() => manager.startNewAttempt({ verifiedNoOrder: false }), { code: 'CHECKOUT_VERIFICATION_REQUIRED' });

  manager.startNewAttempt({ verifiedNoOrder: true });
  assert.equal(storage.values.has(CHECKOUT_ATTEMPT_STORAGE_KEY), false);
  assert.equal(manager.needsVerification, false);
  assert.equal(manager.getOrCreate(payload).key, testKey(2));
});

test('failed expiry cleanup is reported and prevents a new key from being generated', () => {
  const createdAt = 1_700_000_000_000;
  const values = new Map();
  const history = memoryHistory();
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (JSON.parse(value).expired) throw new Error('quota failure');
      values.set(key, value);
    },
    removeItem() { throw new Error('storage unavailable'); },
  };
  let generated = 0;
  const manager = createCheckoutAttemptManager({ storage, history, now: () => createdAt, createKey: () => testKey(++generated) });
  manager.getOrCreate(payload);
  manager.expireIfNeeded(createdAt + CHECKOUT_ATTEMPT_WINDOW_MS);

  assert.equal(manager.cleanupFailed, true);
  assert.equal(values.get(CHECKOUT_ATTEMPT_STORAGE_KEY).includes('9876543210'), true);
  assert.throws(() => manager.startNewAttempt({ verifiedNoOrder: true }), { code: 'CHECKOUT_STORAGE_CLEANUP_FAILED' });
  assert.throws(() => manager.getOrCreate(payload), { code: 'CHECKOUT_ATTEMPT_EXPIRED' });
  assert.equal(generated, 1);
});

test('if marker replacement fails but verified removal succeeds, customer data is removed', () => {
  const createdAt = 1_700_000_000_000;
  const values = new Map();
  const history = memoryHistory();
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (JSON.parse(value).expired) throw new Error('cannot write compact marker');
      values.set(key, value);
    },
    removeItem(key) { values.delete(key); },
  };
  const manager = createCheckoutAttemptManager({ storage, history, now: () => createdAt, createKey: () => testKey(12) });
  manager.getOrCreate(payload);
  manager.expireIfNeeded(createdAt + CHECKOUT_ATTEMPT_WINDOW_MS);

  assert.equal(manager.cleanupFailed, false);
  assert.equal(values.has(CHECKOUT_ATTEMPT_STORAGE_KEY), false);
  assert.equal(history.state.__dineflowCheckoutAttemptStarted, testKey(12));
});

test('successful checkout cleanup removes the stored payload and attempt marker', () => {
  const storage = memoryStorage();
  const history = memoryHistory();
  const manager = createCheckoutAttemptManager({ storage, history, createKey: () => testKey(13) });
  manager.getOrCreate(payload);

  assert.equal(manager.clearAfterSuccess(), true);
  assert.equal(manager.hasAttempt, false);
  assert.equal(storage.values.has(CHECKOUT_ATTEMPT_STORAGE_KEY), false);
  assert.equal(history.state.__dineflowCheckoutAttemptStarted, undefined);
});

test('failed success cleanup retains expiry cleanup so customer data is scrubbed at 24 hours', () => {
  const createdAt = 1_700_000_000_000;
  const values = new Map();
  const history = memoryHistory();
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem() { throw new Error('storage removal blocked'); },
  };
  const manager = createCheckoutAttemptManager({ storage, history, now: () => createdAt, createKey: () => testKey(14) });
  manager.getOrCreate(payload);

  assert.equal(manager.clearAfterSuccess(), false);
  assert.equal(manager.cleanupFailed, true);
  assert.equal(manager.hasAttempt, true);
  manager.expireIfNeeded(createdAt + CHECKOUT_ATTEMPT_WINDOW_MS);

  const marker = JSON.parse(values.get(CHECKOUT_ATTEMPT_STORAGE_KEY));
  assert.equal(marker.expired, true);
  assert.equal(values.get(CHECKOUT_ATTEMPT_STORAGE_KEY).includes('9876543210'), false);
  assert.equal(manager.cleanupFailed, false);
});
