const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { issueToken, protectCsrf } = require('../middleware/csrf');
const { cookieOptions, setSessionCookie } = require('../config/authCookies');
const { uploadImage, deleteImage, uploadsDirectory } = require('../utils/imageStorage');
const { getPublicMenuUrl } = require('../controllers/qrController');
const errorHandler = require('../middleware/errorHandler');
const AppError = require('../utils/AppError');
const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const protect = require('../middleware/auth');

test('CSRF middleware requires matching cookie and header values', () => {
  let nextCalled = false;
  const token = 'a'.repeat(64);
  protectCsrf({
    method: 'POST',
    cookies: { dineflow_csrf: token },
    get: (name) => name === 'x-csrf-token' ? token : undefined,
  }, {}, (error) => {
    assert.equal(error, undefined);
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  let rejected;
  protectCsrf({
    method: 'DELETE',
    cookies: { dineflow_csrf: token },
    get: (name) => name === 'x-csrf-token' ? 'different' : undefined,
  }, {}, (error) => { rejected = error; });
  assert.equal(rejected.statusCode, 403);
  assert.equal(rejected.code, 'CSRF_TOKEN_INVALID');

  let missingTokenError;
  protectCsrf({
    method: 'POST',
    cookies: {},
    get: () => undefined,
  }, {}, (error) => { missingTokenError = error; });
  assert.equal(missingTokenError.statusCode, 403);
  assert.equal(missingTokenError.code, 'CSRF_TOKEN_REQUIRED');
});

test('CSRF origin validation accepts same-origin and normalized FRONTEND_URL variants and rejects foreign origins', () => {
  const token = 'a'.repeat(64);
  const originalFrontend = process.env.FRONTEND_URL;
  const originalMenuUrl = process.env.PUBLIC_MENU_URL;
  const originalEnv = process.env.NODE_ENV;
  const productionOrigin = 'https://dineflow-60nl.onrender.com';

  function makeRequest(origin, host = 'dineflow-60nl.onrender.com') {
    return {
      method: 'POST',
      cookies: { dineflow_csrf: token },
      protocol: 'https',
      get: (name) => {
        if (name === 'origin') return origin;
        if (name === 'host') return host;
        if (name === 'x-csrf-token') return token;
        return undefined;
      },
    };
  }

  function run(req) {
    let result = null;
    protectCsrf(req, {}, (error) => { result = error || 'passed'; });
    return result;
  }

  try {
    process.env.NODE_ENV = 'test';
    process.env.PUBLIC_MENU_URL = `${productionOrigin}/menu`;

    // FRONTEND_URL carrying a path still validates the plain origin
    process.env.FRONTEND_URL = `${productionOrigin}/menu`;
    assert.equal(run(makeRequest(productionOrigin)), 'passed');

    // FRONTEND_URL with a trailing slash also normalizes to the plain origin
    process.env.FRONTEND_URL = `${productionOrigin}/`;
    assert.equal(run(makeRequest(productionOrigin)), 'passed');

    // Case-insensitive host comparison
    assert.equal(run(makeRequest('https://DINEFLOW-60NL.onrender.com')), 'passed');

    // Same-origin request is accepted even when FRONTEND_URL points elsewhere
    process.env.FRONTEND_URL = 'https://admin-console.example.com';
    assert.equal(run(makeRequest('https://api.example.com', 'api.example.com')), 'passed');

    // A genuinely foreign origin is rejected with 403
    process.env.FRONTEND_URL = `${productionOrigin}/menu`;
    const foreign = run(makeRequest('https://evil.example'));
    assert.equal(foreign.statusCode, 403);
    assert.equal(foreign.message, 'Request origin is not allowed');

    // Missing Origin header (non-browser client) is not blocked by the origin check
    assert.equal(run(makeRequest(undefined)), 'passed');
  } finally {
    if (originalFrontend === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = originalFrontend;
    if (originalMenuUrl === undefined) delete process.env.PUBLIC_MENU_URL;
    else process.env.PUBLIC_MENU_URL = originalMenuUrl;
    if (originalEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnv;
  }
});

test('QR URL equivalence tolerates trailing slash variants', () => {
  const { equivalentUrls } = require('../controllers/qrController');
  assert.equal(equivalentUrls('https://dineflow-60nl.onrender.com/menu', 'https://dineflow-60nl.onrender.com/menu/'), true);
  assert.equal(equivalentUrls('https://dineflow-60nl.onrender.com/menu', 'https://dineflow-60nl.onrender.com/menu'), true);
  assert.equal(equivalentUrls('https://dineflow-60nl.onrender.com/menu', 'https://other.example/menu'), false);
  assert.equal(equivalentUrls('https://dineflow-60nl.onrender.com/menu', 'https://dineflow-60nl.onrender.com/dashboard'), false);
});


test('CSRF token issuance reuses a valid cookie and replaces missing or malformed values', () => {
  function issue(cookies = {}) {
    let responseBody;
    const setCookies = [];
    issueToken({ cookies }, {
      cookie: (...args) => setCookies.push(args),
      json: (body) => { responseBody = body; },
    }, (error) => { throw error; });
    return { token: responseBody.data.csrfToken, setCookies };
  }

  const first = issue();
  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.equal(first.setCookies.length, 1);

  const refreshed = issue({ dineflow_csrf: first.token });
  assert.equal(refreshed.token, first.token);
  assert.equal(refreshed.setCookies.length, 0);

  const malformed = issue({ dineflow_csrf: 'invalid' });
  assert.match(malformed.token, /^[a-f0-9]{64}$/);
  assert.notEqual(malformed.token, 'invalid');
  assert.equal(malformed.setCookies.length, 1);
});

test('CSRF mismatch errors expose a stable code for safe client recovery', () => {
  const error = new AppError('Invalid CSRF token', 403);
  error.code = 'CSRF_TOKEN_INVALID';
  let responseBody;
  const response = {
    statusCode: 0,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      responseBody = body;
    },
  };

  errorHandler(error, {}, response, () => {});

  assert.equal(response.statusCode, 403);
  assert.equal(responseBody.code, 'CSRF_TOKEN_INVALID');
});

test('production authentication cookie is HttpOnly, Secure, and SameSite strict by default', () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousSameSite = process.env.COOKIE_SAME_SITE;
  process.env.NODE_ENV = 'production';
  delete process.env.COOKIE_SAME_SITE;
  try {
    assert.deepEqual(cookieOptions(), {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api',
    });
    let cookieOptionsReceived;
    setSessionCookie({ cookie: (name, value, options) => { cookieOptionsReceived = options; } }, 'signed');
    assert.equal(cookieOptionsReceived.httpOnly, true);
    assert.equal(cookieOptionsReceived.secure, true);
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    if (previousSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
    else process.env.COOKIE_SAME_SITE = previousSameSite;
  }
});

test('image storage checks file signatures and removes local files safely', async () => {
  const invalid = Buffer.from('not an image');
  await assert.rejects(uploadImage(invalid, 'foods'), { statusCode: 400 });

  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
    'base64'
  );
  const stored = await uploadImage(png, 'foods');
  assert.match(stored.imageUrl, /^\/uploads\/foods\//);
  const filePath = path.join(uploadsDirectory, stored.imagePublicId.slice('local:'.length));
  assert.equal(fs.existsSync(filePath), true);
  await deleteImage(stored.imagePublicId);
  assert.equal(fs.existsSync(filePath), false);
});

test('QR URL configuration only permits an absolute public menu URL', () => {
  const oldValue = process.env.PUBLIC_MENU_URL;
  const oldNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  process.env.PUBLIC_MENU_URL = 'http://localhost:5173/menu';
  try {
    assert.equal(getPublicMenuUrl(), 'http://localhost:5173/menu');
    process.env.PUBLIC_MENU_URL = 'https://example.com/admin/dashboard';
    assert.throws(() => getPublicMenuUrl(), { statusCode: 500 });
    process.env.NODE_ENV = 'production';
    process.env.PUBLIC_MENU_URL = 'https://localhost/menu';
    assert.throws(() => getPublicMenuUrl(), { statusCode: 500 });
    process.env.PUBLIC_MENU_URL = 'https://127.0.0.1/menu';
    assert.throws(() => getPublicMenuUrl(), { statusCode: 500 });
    process.env.PUBLIC_MENU_URL = 'https://restaurant.example/menu';
    assert.equal(getPublicMenuUrl(), 'https://restaurant.example/menu');
  } finally {
    if (oldValue === undefined) delete process.env.PUBLIC_MENU_URL;
    else process.env.PUBLIC_MENU_URL = oldValue;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldNodeEnv;
  }
});

test('authentication middleware rejects revoked and mismatched restaurant sessions', async () => {
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
  const originalFindById = Admin.findById;
  const restaurantId = '66a200000000000000000001';
  try {
    const token = jwt.sign({
      adminId: '66a100000000000000000001',
      restaurantId,
      authVersion: 0,
    }, process.env.JWT_SECRET);

    Admin.findById = () => ({ select: async () => ({ authVersion: 1, restaurantId }) });
    let revokedError;
    await protect({ cookies: { dineflow_session: token } }, {}, (error) => { revokedError = error; });
    assert.equal(revokedError.statusCode, 401);

    Admin.findById = () => ({ select: async () => ({ authVersion: 0, restaurantId: '66a300000000000000000001' }) });
    let ownershipError;
    await protect({ cookies: { dineflow_session: token } }, {}, (error) => { ownershipError = error; });
    assert.equal(ownershipError.statusCode, 401);
  } finally {
    Admin.findById = originalFindById;
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  }
});

test('login rate limiter blocks attempts after the configured maximum', () => {
  const { createRateLimiter } = require('../middleware/rateLimit');
  const limiter = createRateLimiter({
    windowMs: 1000,
    max: 3,
    keyGenerator: () => 'fixed-key',
    message: 'Too many login attempts.',
  });

  const outcomes = [];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    limiter({ ip: '127.0.0.1', body: { email: 'a@b.c' } }, { setHeader: () => {} }, (error) => {
      outcomes.push(error ? error.statusCode : null);
    });
  }
  assert.deepEqual(outcomes, [null, null, null, 429, 429]);

  const limited = outcomes.find((code) => code === 429);
  assert.equal(limited, 429);
});

test('cloudinary upload returns a secure URL and public id on success', async () => {
  const cloudinary = require('cloudinary').v2;
  const { uploadImage, deleteImage } = require('../utils/imageStorage');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
    'base64'
  );

  const originalEnv = { ...process.env };
  process.env.NODE_ENV = 'test';
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = '123456789012345';
  process.env.CLOUDINARY_API_SECRET = 'test-secret-value-1234567890';

  const originalUploadStream = cloudinary.uploader.upload_stream;
  const originalDestroy = cloudinary.uploader.destroy;
  cloudinary.uploader.upload_stream = (options, callback) => {
    const stream = {
      end: () => callback(null, {
        secure_url: 'https://res.cloudinary.com/test-cloud/image/upload/v1/dineflow/foods/abc123.png',
        public_id: 'dineflow/foods/abc123',
      }),
    };
    return stream;
  };
  let destroyedId = null;
  cloudinary.uploader.destroy = (publicId) => {
    destroyedId = publicId;
    return Promise.resolve({ result: 'ok' });
  };

  try {
    const uploaded = await uploadImage(png, 'foods');
    assert.equal(uploaded.imageUrl, 'https://res.cloudinary.com/test-cloud/image/upload/v1/dineflow/foods/abc123.png');
    assert.equal(uploaded.imagePublicId, 'cloudinary:dineflow/foods/abc123');

    await deleteImage(uploaded.imagePublicId);
    assert.equal(destroyedId, 'dineflow/foods/abc123');
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
    cloudinary.uploader.destroy = originalDestroy;
    for (const key of Object.keys(originalEnv)) process.env[key] = originalEnv[key];
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
  }
});

test('cloudinary upload and cleanup failures return safe errors without leaking credentials', async () => {
  const cloudinary = require('cloudinary').v2;
  const { uploadImage, deleteImage } = require('../utils/imageStorage');
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
    'base64'
  );

  const originalEnv = { ...process.env };
  const secretValue = 'test-secret-value-1234567890';
  process.env.NODE_ENV = 'test';
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud';
  process.env.CLOUDINARY_API_KEY = '123456789012345';
  process.env.CLOUDINARY_API_SECRET = secretValue;

  const originalUploadStream = cloudinary.uploader.upload_stream;
  const originalDestroy = cloudinary.uploader.destroy;
  const originalError = console.error;
  console.error = () => {};
  cloudinary.uploader.upload_stream = (options, callback) => {
    const stream = {
      end: () => callback({ http_code: 401, message: 'Invalid Signature abc123' }),
    };
    return stream;
  };
  cloudinary.uploader.destroy = () => Promise.reject({ http_code: 500, message: 'destroy exploded' });

  try {
    await assert.rejects(
      uploadImage(png, 'foods'),
      (error) => error.statusCode === 502 && !error.message.includes(secretValue)
    );
    await assert.rejects(
      deleteImage('cloudinary:dineflow/foods/missing'),
      (error) => error.statusCode === 502 && !error.message.includes(secretValue)
    );
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
    cloudinary.uploader.destroy = originalDestroy;
    console.error = originalError;
    for (const key of Object.keys(originalEnv)) process.env[key] = originalEnv[key];
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
  }
});
