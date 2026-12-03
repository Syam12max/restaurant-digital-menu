export const CHECKOUT_ATTEMPT_STORAGE_KEY = 'dineflow-checkout-attempt-v1';
export const CHECKOUT_ATTEMPT_WINDOW_MS = 24 * 60 * 60 * 1000;
const LEGACY_CHECKOUT_KEY = 'dineflow-checkout-idempotency';
const HISTORY_ATTEMPT_MARKER = '__dineflowCheckoutAttemptStarted';
const STORAGE_VERSION = 1;
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VERIFICATION_MARKER = 'NEEDS_VERIFICATION';

function getBrowserStorage() {
  try { return globalThis.sessionStorage; } catch { return null; }
}

function normalizePayload(payload) {
  return {
    items: [...payload.items].sort((left, right) => left.foodId.localeCompare(right.foodId)),
    customer: {
      name: payload.customer.name,
      phone: payload.customer.phone,
      address: payload.customer.address,
      pinCode: payload.customer.pinCode,
    },
    specialInstructions: payload.specialInstructions || '',
  };
}

function samePayload(left, right) {
  return JSON.stringify(normalizePayload(left)) === JSON.stringify(normalizePayload(right));
}

function validTimestamp(value, now) {
  return Number.isSafeInteger(value) && value > 0 && value <= now;
}

function hasExactKeys(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function validPayload(payload) {
  if (!hasExactKeys(payload, ['items', 'customer', 'specialInstructions']) || !Array.isArray(payload.items)) return false;
  if (!hasExactKeys(payload.customer, ['name', 'phone', 'address', 'pinCode']) ||
      !Object.values(payload.customer).every((value) => typeof value === 'string') ||
      typeof payload.specialInstructions !== 'string') return false;
  return payload.items.every((item) => hasExactKeys(item, ['foodId', 'quantity']) &&
    typeof item.foodId === 'string' && Number.isInteger(item.quantity));
}

function recoveryRecord(key, createdAt) {
  const safeKey = typeof key === 'string' && UUID_V4_PATTERN.test(key) ? key : VERIFICATION_MARKER;
  return { version: STORAGE_VERSION, key: safeKey, createdAt, expired: true };
}

export function createCheckoutAttemptManager({
  storage = getBrowserStorage(),
  history = globalThis.window?.history,
  createKey = () => globalThis.crypto.randomUUID(),
  now = () => Date.now(),
} = {}) {
  let attempt = null;
  let needsVerification = false;
  let expired = false;
  let cleanupFailed = false;
  let historyMarkerPersisted = false;
  let storageReadFailed = false;
  let sessionRecordPersisted = false;
  let expiryTimer = null;

  function clearExpiryTimer() {
    if (expiryTimer !== null) clearTimeout(expiryTimer);
    expiryTimer = null;
  }

  function readHistoryMarker() {
    try {
      const rawMarker = history?.state?.[HISTORY_ATTEMPT_MARKER] || null;
      if (!rawMarker) {
        historyMarkerPersisted = false;
        return null;
      }
      const marker = typeof rawMarker === 'string' && (UUID_V4_PATTERN.test(rawMarker) || rawMarker === VERIFICATION_MARKER)
        ? rawMarker
        : VERIFICATION_MARKER;
      if (marker !== rawMarker) markAttemptStarted(marker);
      else historyMarkerPersisted = true;
      return marker;
    } catch {
      historyMarkerPersisted = false;
      return null;
    }
  }

  function markAttemptStarted(key) {
    try {
      const safeKey = typeof key === 'string' && (UUID_V4_PATTERN.test(key) || key === VERIFICATION_MARKER)
        ? key
        : VERIFICATION_MARKER;
      const current = history?.state;
      history?.replaceState({ ...(current && typeof current === 'object' ? current : {}), [HISTORY_ATTEMPT_MARKER]: safeKey }, '');
      historyMarkerPersisted = history?.state?.[HISTORY_ATTEMPT_MARKER] === safeKey;
    } catch {
      historyMarkerPersisted = false;
    }
  }

  function replaceSensitiveRecordWithMarker(key, createdAt) {
    const marker = recoveryRecord(key, createdAt);
    if (!storage) {
      cleanupFailed = sessionRecordPersisted;
      return !sessionRecordPersisted;
    }
    try {
      const serialized = JSON.stringify(marker);
      storage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, serialized);
      if (storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) !== serialized) throw new Error('Recovery marker write could not be verified');
      sessionRecordPersisted = false;
      cleanupFailed = false;
      return true;
    } catch {
      try {
        if (!historyMarkerPersisted) throw new Error('No persistent recovery marker is available');
        if (!storage || typeof storage.removeItem !== 'function') throw new Error('Storage removal is unavailable');
        storage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
        if (storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) !== null) throw new Error('Stored checkout data could not be verified as removed');
        sessionRecordPersisted = false;
        cleanupFailed = false;
        return true;
      } catch {
        sessionRecordPersisted = true;
        cleanupFailed = true;
        return false;
      }
    }
  }

  function expireCurrentAttempt() {
    if (!attempt) return false;
    const { key, createdAt } = attempt;
    clearExpiryTimer();
    attempt = null;
    expired = true;
    needsVerification = true;
    replaceSensitiveRecordWithMarker(key, createdAt);
    // Never remove this browser-history marker on expiry. It makes Back,
    // Forward, or reload fail closed even if sessionStorage removal failed.
    return true;
  }

  function expireIfNeeded(at = now()) {
    if (attempt && at >= attempt.createdAt + CHECKOUT_ATTEMPT_WINDOW_MS) {
      expireCurrentAttempt();
    }
    return expired;
  }

  function scheduleExpiry() {
    clearExpiryTimer();
    if (!attempt) return;
    const delay = Math.max(0, attempt.createdAt + CHECKOUT_ATTEMPT_WINDOW_MS - now());
    expiryTimer = setTimeout(() => {
      expiryTimer = null;
      if (!expireIfNeeded()) scheduleExpiry();
    }, delay);
    expiryTimer.unref?.();
  }

  function loadStoredAttempt() {
    let saved = null;
    try {
      saved = storage?.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) || null;
      sessionRecordPersisted = Boolean(saved);
      if (!saved && storage?.getItem(LEGACY_CHECKOUT_KEY)) {
        needsVerification = true;
        expired = true;
      }
    } catch {
      // A history marker below detects an attempt when storage cannot be read.
      storageReadFailed = true;
    }

    if (!saved) return;
    let parsed;
    try {
      parsed = JSON.parse(saved);
    } catch {
      needsVerification = true;
      expired = true;
      const marker = readHistoryMarker();
      const recoveryKey = typeof marker === 'string' && UUID_V4_PATTERN.test(marker) ? marker : VERIFICATION_MARKER;
      if (!marker) markAttemptStarted(recoveryKey);
      replaceSensitiveRecordWithMarker(recoveryKey, null);
      return;
    }

    if (parsed?.expired === true) {
      needsVerification = true;
      expired = true;
      const markerKeys = ['version', 'key', 'createdAt', 'expired'];
      const markerValid = hasExactKeys(parsed, markerKeys) && parsed.version === STORAGE_VERSION &&
        typeof parsed.key === 'string' && (UUID_V4_PATTERN.test(parsed.key) || parsed.key === VERIFICATION_MARKER) && parsed.expired === true &&
        (parsed.createdAt === null || validTimestamp(parsed.createdAt, now()));
      if (!markerValid) {
        const existingMarker = readHistoryMarker();
        const key = typeof parsed?.key === 'string' && UUID_V4_PATTERN.test(parsed.key)
          ? parsed.key
          : typeof existingMarker === 'string' && UUID_V4_PATTERN.test(existingMarker) ? existingMarker : VERIFICATION_MARKER;
        const createdAt = validTimestamp(parsed?.createdAt, now()) ? parsed.createdAt : null;
        if (!existingMarker) markAttemptStarted(key);
        replaceSensitiveRecordWithMarker(key, createdAt);
      }
      return;
    }

    const at = now();
    const validRecord = parsed?.version === STORAGE_VERSION &&
      hasExactKeys(parsed, ['version', 'key', 'payload', 'createdAt']) &&
      typeof parsed.key === 'string' && UUID_V4_PATTERN.test(parsed.key) && validPayload(parsed.payload) && validTimestamp(parsed.createdAt, at);
    if (!validRecord) {
      needsVerification = true;
      expired = true;
      const marker = readHistoryMarker();
      const key = typeof parsed?.key === 'string' && UUID_V4_PATTERN.test(parsed.key)
        ? parsed.key
        : typeof marker === 'string' && UUID_V4_PATTERN.test(marker) ? marker : VERIFICATION_MARKER;
      const createdAt = validTimestamp(parsed?.createdAt, at) ? parsed.createdAt : null;
      if (!marker) markAttemptStarted(key);
      replaceSensitiveRecordWithMarker(key, createdAt);
      return;
    }

    if (at >= parsed.createdAt + CHECKOUT_ATTEMPT_WINDOW_MS) {
      needsVerification = true;
      expired = true;
      if (!readHistoryMarker()) markAttemptStarted(parsed.key);
      replaceSensitiveRecordWithMarker(parsed.key, parsed.createdAt);
      return;
    }

    try {
      attempt = { key: parsed.key, payload: normalizePayload(parsed.payload), createdAt: parsed.createdAt };
    } catch {
      needsVerification = true;
      expired = true;
      if (!readHistoryMarker()) markAttemptStarted(parsed.key);
      replaceSensitiveRecordWithMarker(parsed.key, parsed.createdAt);
    }
  }

  loadStoredAttempt();
  const historyMarker = readHistoryMarker();
  if (historyMarker && (storageReadFailed || !storage)) {
    // If storage reads are unavailable, an old payload may still be present;
    // report the uncertainty rather than implying that it was erased.
    cleanupFailed = true;
    sessionRecordPersisted = true;
  }
  if (historyMarker && (!attempt || historyMarker !== attempt.key)) {
    if (attempt) {
      replaceSensitiveRecordWithMarker(typeof historyMarker === 'string' ? historyMarker : attempt.key, attempt.createdAt);
      attempt = null;
    }
    needsVerification = true;
    expired = true;
  }
  if (!attempt && historyMarker) {
    needsVerification = true;
  }
  scheduleExpiry();

  function persistAttempt() {
    if (storage) try {
      const serialized = JSON.stringify({
        version: STORAGE_VERSION,
        ...attempt,
      });
      storage.setItem(CHECKOUT_ATTEMPT_STORAGE_KEY, serialized);
      sessionRecordPersisted = storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) === serialized;
    } catch {
      // Keep the attempt in memory; the history marker makes reload fail closed.
    }
    markAttemptStarted(attempt.key);
    if (!historyMarkerPersisted) {
      const error = new Error('Checkout retry information cannot be saved safely in this browser.');
      error.code = 'CHECKOUT_RECOVERY_UNAVAILABLE';
      throw error;
    }
  }

  function getOrCreate(payload) {
    expireIfNeeded();
    if (needsVerification) {
      const error = new Error('Verify with the restaurant whether an order exists before starting another checkout attempt.');
      error.code = expired ? 'CHECKOUT_ATTEMPT_EXPIRED' : 'CHECKOUT_VERIFICATION_REQUIRED';
      throw error;
    }

    const normalized = normalizePayload(payload);
    if (attempt && !samePayload(attempt.payload, normalized)) {
      const error = new Error('This checkout attempt is tied to its original details. Verify its outcome before changing the order.');
      error.code = 'CHECKOUT_ATTEMPT_PAYLOAD_MISMATCH';
      throw error;
    }
    if (!attempt) {
      const key = createKey();
      if (typeof key !== 'string' || !UUID_V4_PATTERN.test(key)) {
        const error = new Error('A valid checkout idempotency key could not be created.');
        error.code = 'CHECKOUT_KEY_INVALID';
        throw error;
      }
      attempt = { key, payload: normalized, createdAt: now() };
    }
    persistAttempt();
    scheduleExpiry();
    return attempt;
  }

  function removeStoredData() {
    if (!storage) {
      cleanupFailed = sessionRecordPersisted;
      return !sessionRecordPersisted;
    }
    try {
      if (typeof storage.removeItem !== 'function') throw new Error('Storage removal is unavailable');
      storage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
      storage.removeItem(LEGACY_CHECKOUT_KEY);
      if (storage.getItem(CHECKOUT_ATTEMPT_STORAGE_KEY) !== null || storage.getItem(LEGACY_CHECKOUT_KEY) !== null) {
        throw new Error('Saved checkout data could not be verified as removed');
      }
      sessionRecordPersisted = false;
      cleanupFailed = false;
      return true;
    } catch {
      sessionRecordPersisted = true;
      cleanupFailed = true;
      return false;
    }
  }

  function clearHistoryMarker() {
    try {
      const current = history?.state;
      if (current && typeof current === 'object') {
        const next = { ...current };
        delete next[HISTORY_ATTEMPT_MARKER];
        history?.replaceState(next, '');
      }
    } catch {
      // Retaining a marker is safer than forgetting a possible order attempt.
    }
    historyMarkerPersisted = false;
  }

  return {
    get attempt() { return attempt; },
    get needsVerification() { return needsVerification; },
    get expired() { return expired; },
    get cleanupFailed() { return cleanupFailed; },
    get hasAttempt() { return Boolean(attempt); },
    expireIfNeeded,
    getOrCreate,
    clearAfterSuccess() {
      const removed = removeStoredData();
      needsVerification = false;
      expired = false;
      if (removed) {
        clearExpiryTimer();
        attempt = null;
        clearHistoryMarker();
      } else {
        // Keep the expiry timer and attempt metadata so the payload is scrubbed
        // at the 24-hour boundary even after the UI navigates to tracking.
      }
      return removed;
    },
    startNewAttempt({ verifiedNoOrder } = {}) {
      if (verifiedNoOrder !== true) {
        const error = new Error('Confirm that you verified whether an order exists before starting a new attempt.');
        error.code = 'CHECKOUT_VERIFICATION_REQUIRED';
        throw error;
      }
      if (!removeStoredData()) {
        const error = new Error('Saved checkout details could not be removed. No new attempt was started.');
        error.code = 'CHECKOUT_STORAGE_CLEANUP_FAILED';
        throw error;
      }
      attempt = null;
      clearExpiryTimer();
      needsVerification = false;
      expired = false;
      cleanupFailed = false;
      // Keep the previous marker until the next attempt writes its own key.
    },
  };
}
