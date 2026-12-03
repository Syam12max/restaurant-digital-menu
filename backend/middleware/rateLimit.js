const AppError = require('../utils/AppError');

/**
 * Fixed-window in-memory rate limiter.
 *
 * Suitable for the single-process DineFlow API. For multi-instance
 * production hosting, back this with a shared store such as Redis.
 */
function createRateLimiter({ windowMs, max, keyGenerator, message }) {
  const buckets = new Map();

  function prune(now) {
    if (buckets.size < 5000) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  return function rateLimit(req, res, next) {
    const now = Date.now();
    prune(now);

    const key = keyGenerator(req);
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));

    if (bucket.count > max) {
      const error = new AppError(message, 429);
      error.code = 'RATE_LIMITED';
      return next(error);
    }
    return next();
  };
}

function loginRateLimiter() {
  const windowMs = Number(process.env.LOGIN_RATE_WINDOW_MS) || 15 * 60 * 1000;
  const max = Number(process.env.LOGIN_RATE_MAX) || 10;
  return createRateLimiter({
    windowMs,
    max,
    keyGenerator: (req) => {
      const ip = req.ip || req.socket?.remoteAddress || 'unknown';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      return `${ip}|${email}`;
    },
    message: `Too many login attempts. Try again in ${Math.ceil(windowMs / 60000)} minutes.`,
  });
}

function publicRateLimiter(prefix, fallbackMax) {
  const windowMs = Number(process.env[`${prefix}_RATE_WINDOW_MS`]) || 15 * 60 * 1000;
  const max = Number(process.env[`${prefix}_RATE_MAX`]) || fallbackMax;
  return createRateLimiter({
    windowMs,
    max,
    keyGenerator: (req) => req.ip || req.socket?.remoteAddress || 'unknown',
    message: 'Too many requests. Please try again later.',
  });
}

const orderCreationRateLimiter = () => publicRateLimiter('ORDER_CREATE', 8);
const pinLookupRateLimiter = () => publicRateLimiter('PIN_LOOKUP', 30);
const trackingRateLimiter = () => publicRateLimiter('ORDER_TRACK', 30);

module.exports = { createRateLimiter, loginRateLimiter, orderCreationRateLimiter, pinLookupRateLimiter, trackingRateLimiter };
