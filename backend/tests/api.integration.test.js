const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const fs = require('node:fs');
const mongoose = require('mongoose');
const path = require('node:path');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { uploadsDirectory } = require('../utils/imageStorage');

require('../config/db');

let mongo;
let server;
let baseUrl;
let cookieHeader;
let csrfToken;

const frontendOrigin = 'http://localhost:5173';
const adminEmail = 'admin@dineflow.test';
const adminPassword = 'Dineflow-test-password-2026';

async function request(path, { method = 'GET', body, headers = {}, cookies = true, origin = frontendOrigin } = {}) {
  const requestHeaders = new Headers(headers);
  if (origin !== null) requestHeaders.set('Origin', origin);
  if (cookies && cookieHeader) requestHeaders.set('Cookie', cookieHeader);
  if (body && !(body instanceof FormData) && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
    requestHeaders.set('X-CSRF-Token', csrfToken);
  }
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
  });
}

function firstCookie(response, name) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
  assert.ok(cookie, `Expected ${name} Set-Cookie header`);
  return cookie.split(';')[0];
}

async function parseResponse(response) {
  return response.json();
}

test('authenticated API workflows, image storage, public menu, QR, and analytics', async (t) => {
  process.env.NODE_ENV = 'test';
  process.env.FRONTEND_URL = frontendOrigin;
  process.env.JWT_SECRET = 'integration-test-secret-with-at-least-thirty-two-characters';
  process.env.PUBLIC_MENU_URL = `${frontendOrigin}/menu`;
  process.env.COOKIE_SAME_SITE = 'strict';
  // Force local image storage: dotenv does not override variables already set,
  // and real Cloudinary credentials must never be used by the test suite.
  for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
    process.env[key] = '';
  }

  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  await mongoose.connect(process.env.MONGODB_URI);

  const Restaurant = require('../models/Restaurant');
  const Admin = require('../models/Admin');
  const Category = require('../models/Category');
  const restaurant = await Restaurant.create({
    name: 'Test Restaurant',
    description: 'Integration test menu',
    address: '1 Test Lane',
    phone: '+1 555 0100',
    openingHours: '10:00-20:00',
  });
  await Admin.create({
    name: 'Test Admin',
    email: adminEmail,
    passwordHash: await bcrypt.hash(adminPassword, 4),
    restaurantId: restaurant._id,
  });

  const app = require('../server');
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  await t.test('database health is ready', async () => {
    const response = await request('/health', { cookies: false });
    assert.equal(response.status, 200);
    assert.equal((await parseResponse(response)).data.database, 'connected');
  });

  await t.test('CSRF token, login, invalid login, and protected access', async () => {
    const csrfResponse = await request('/auth/csrf', { cookies: false });
    assert.equal(csrfResponse.status, 200);
    csrfToken = (await parseResponse(csrfResponse)).data.csrfToken;
    const csrfCookie = firstCookie(csrfResponse, 'dineflow_csrf');
    assert.match(csrfCookie, /^dineflow_csrf=/);

    cookieHeader = csrfCookie;
    const missingCsrf = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: { Origin: frontendOrigin, Cookie: cookieHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Blocked' }),
    });
    assert.equal(missingCsrf.status, 403);

    const invalidLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: adminEmail, password: 'incorrect-password' },
      cookies: true,
    });
    assert.equal(invalidLogin.status, 401);

    const login = await request('/auth/login', {
      method: 'POST',
      body: { email: adminEmail, password: adminPassword },
    });
    assert.equal(login.status, 200);
    const loginData = await parseResponse(login);
    assert.equal(loginData.data.admin.email, adminEmail);
    assert.equal(Object.hasOwn(loginData.data, 'token'), false);
    assert.equal(Object.hasOwn(loginData.data.admin, 'passwordHash'), false);
    assert.equal(Object.hasOwn(loginData.data.admin, 'authVersion'), false);
    assert.match(
      login.headers.getSetCookie().find((value) => value.startsWith('dineflow_session=')),
      /HttpOnly/i
    );
    const sessionCookie = firstCookie(login, 'dineflow_session');
    cookieHeader = `${csrfCookie}; ${sessionCookie}`;
    assert.match(sessionCookie, /^dineflow_session=/);

    const protectedResponse = await request('/categories');
    assert.equal(protectedResponse.status, 200);
    const profile = await request('/auth/me');
    assert.equal(profile.status, 200);
    assert.equal(Object.hasOwn((await parseResponse(profile)).data.admin, 'authVersion'), false);
    const noSession = await request('/categories', { cookies: false });
    assert.equal(noSession.status, 401);

    const invalidSession = await request('/categories', {
      headers: { Cookie: `${csrfCookie}; dineflow_session=not-a-valid-jwt` },
      cookies: false,
    });
    assert.equal(invalidSession.status, 401);
  });

  let categoryId;
  let foodId;
  let storedImagePublicId;
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
    'base64'
  );

  await t.test('category and food CRUD validate values and relationships', async () => {
    const nonObjectBody = await fetch(`${baseUrl}/categories`, {
      method: 'POST',
      headers: {
        Origin: frontendOrigin,
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfToken,
        'Content-Type': 'application/json',
      },
      body: 'null',
    });
    assert.equal(nonObjectBody.status, 400);

    const categoryResponse = await request('/categories', {
      method: 'POST',
      body: { name: 'Test Mains', displayOrder: 1 },
    });
    assert.equal(categoryResponse.status, 201);
    categoryId = (await parseResponse(categoryResponse)).data.category._id;

    const duplicate = await request('/categories', {
      method: 'POST',
      body: { name: 'Test Mains', displayOrder: 1 },
    });
    assert.equal(duplicate.status, 409);

    const caseDuplicate = await request('/categories', {
      method: 'POST',
      body: { name: 'test mains', displayOrder: 1 },
    });
    assert.equal(caseDuplicate.status, 409);

    const sidesResponse = await request('/categories', {
      method: 'POST',
      body: { name: 'Test Sides', displayOrder: 2 },
    });
    assert.equal(sidesResponse.status, 201);
    const sidesId = (await parseResponse(sidesResponse)).data.category._id;

    const renameDuplicate = await request(`/categories/${categoryId}`, {
      method: 'PUT',
      body: { name: 'test sides' },
    });
    assert.equal(renameDuplicate.status, 409);

    const removedSides = await request(`/categories/${sidesId}`, { method: 'DELETE' });
    assert.equal(removedSides.status, 200);

    const invalidPrice = await request('/foods', {
      method: 'POST',
      body: { name: 'Bad dish', categoryId, price: 'NaN' },
    });
    assert.equal(invalidPrice.status, 400);
    const negativePrice = await request('/foods', {
      method: 'POST',
      body: { name: 'Bad dish', categoryId, price: -1 },
    });
    assert.equal(negativePrice.status, 400);

    const invalidBoolean = await request('/foods', {
      method: 'POST',
      body: { name: 'Bad dish', categoryId, price: 2, isAvailable: 'yes' },
    });
    assert.equal(invalidBoolean.status, 400);

    const foodResponse = await request('/foods', {
      method: 'POST',
      body: { name: 'Herb Soup', categoryId, price: 7.5, description: 'Warm and fresh', isAvailable: true },
    });
    assert.equal(foodResponse.status, 201);
    foodId = (await parseResponse(foodResponse)).data.food._id;
    const foodList = await request('/foods');
    assert.equal(foodList.status, 200);
    assert.equal((await parseResponse(foodList)).data.foods.length, 1);
    const getFood = await request(`/foods/${foodId}`);
    assert.equal(getFood.status, 200);

    const foodUpdate = await request(`/foods/${foodId}`, {
      method: 'PUT',
      body: { price: 'Infinity' },
    });
    assert.equal(foodUpdate.status, 400);
    const priceUpdate = await request(`/foods/${foodId}`, {
      method: 'PUT',
      body: { price: '8.25' },
    });
    assert.equal(priceUpdate.status, 200);
    assert.equal((await parseResponse(priceUpdate)).data.food.price, 8.25);
    const persistedFood = await request(`/foods/${foodId}`);
    assert.equal((await parseResponse(persistedFood)).data.food.price, 8.25);

    const foreignRestaurant = await Restaurant.create({
      name: 'Other Restaurant',
      address: '3 Test Lane',
      phone: '+1 555 0122',
      openingHours: '08:00-18:00',
      menuSlug: 'other',
    });
    const foreignCategory = await Category.create({
      restaurantId: foreignRestaurant._id,
      name: 'Other Category',
    });
    const crossRestaurantFood = await request('/foods', {
      method: 'POST',
      body: { name: 'Foreign food', categoryId: String(foreignCategory._id), price: 4 },
    });
    assert.equal(crossRestaurantFood.status, 404);
    const crossRestaurantCategory = await request(`/categories/${foreignCategory._id}`);
    assert.equal(crossRestaurantCategory.status, 404);

    const categoryInUse = await request(`/categories/${categoryId}`, { method: 'DELETE' });
    assert.equal(categoryInUse.status, 409);

    const updateCategory = await request(`/categories/${categoryId}`, {
      method: 'PUT',
      body: { name: 'Seasonal Mains', displayOrder: 2 },
    });
    assert.equal(updateCategory.status, 200);
  });

  await t.test('image upload verifies actual type, replaces, and deletes safely', async () => {
    const formData = new FormData();
    formData.set('name', 'Herb Soup');
    formData.set('categoryId', categoryId);
    formData.set('price', '7.5');
    formData.set('description', 'Warm and fresh');
    formData.set('isAvailable', 'true');
    formData.set('image', new Blob([png], { type: 'text/plain' }), 'dish.txt');
    const upload = await request(`/foods/${foodId}`, { method: 'PUT', body: formData });
    assert.equal(upload.status, 200);
    let updatedFood = (await parseResponse(upload)).data.food;
    assert.match(updatedFood.imageUrl, /^\/uploads\/foods\//);
    storedImagePublicId = updatedFood.imagePublicId;
    const previousPath = path.join(uploadsDirectory, storedImagePublicId.slice('local:'.length));

    const replacementForm = new FormData();
    replacementForm.set('name', 'Herb Soup');
    replacementForm.set('categoryId', categoryId);
    replacementForm.set('price', '7.5');
    replacementForm.set('description', 'Warm and fresh');
    replacementForm.set('isAvailable', 'true');
    replacementForm.set('image', new Blob([png], { type: 'image/png' }), 'replacement.png');
    const replacement = await request(`/foods/${foodId}`, { method: 'PUT', body: replacementForm });
    assert.equal(replacement.status, 200);
    updatedFood = (await parseResponse(replacement)).data.food;
    assert.notEqual(updatedFood.imagePublicId, storedImagePublicId);
    assert.equal(fs.existsSync(previousPath), false);
    storedImagePublicId = updatedFood.imagePublicId;

    const badForm = new FormData();
    badForm.set('name', 'Herb Soup');
    badForm.set('categoryId', categoryId);
    badForm.set('price', '7.5');
    badForm.set('image', new Blob(['not an image'], { type: 'image/png' }), 'image.png');
    const invalidImage = await request(`/foods/${foodId}`, { method: 'PUT', body: badForm });
    assert.equal(invalidImage.status, 400);

    const removeImage = await request(`/foods/${foodId}/image`, { method: 'DELETE' });
    assert.equal(removeImage.status, 200);
    updatedFood = (await parseResponse(removeImage)).data.food;
    assert.equal(updatedFood.imageUrl, '');
    assert.equal(updatedFood.imagePublicId, '');
    assert.equal(storedImagePublicId.startsWith('local:foods/'), true);
  });

  await t.test('public menu exposes availability status and only public fields', async () => {
    const publicResponse = await request('/menu', { cookies: false });
    assert.equal(publicResponse.status, 200);
    let menu = (await parseResponse(publicResponse)).data;
    assert.equal(menu.foods.length, 1);
    assert.equal(menu.foods[0].isAvailable, true);
    const searchMenu = await request('/menu?search=Herb', { cookies: false });
    assert.equal((await parseResponse(searchMenu)).data.foods.length, 1);
    const categoryMenu = await request(`/menu?categoryId=${categoryId}`, { cookies: false });
    assert.equal((await parseResponse(categoryMenu)).data.foods.length, 1);
    assert.equal(menu.restaurant.name, 'Test Restaurant');
    assert.equal(Object.hasOwn(menu.restaurant, 'logoPublicId'), false);
    assert.equal(Object.hasOwn(menu.foods[0], 'imagePublicId'), false);

    const availability = await request(`/foods/${foodId}/availability`, {
      method: 'PATCH',
      body: { isAvailable: false },
    });
    assert.equal(availability.status, 200);
    const unavailableMenu = await request('/menu', { cookies: false });
    menu = (await parseResponse(unavailableMenu)).data;
    assert.equal(menu.foods.length, 1);
    assert.equal(menu.foods[0].isAvailable, false);
    assert.equal(menu.categories.length, 1);
  });

  await t.test('restaurant settings, logo, QR, and database analytics work', async () => {
    const settings = await request('/restaurant/settings');
    assert.equal(settings.status, 200);
    const invalidSettings = await request('/restaurant/settings', {
      method: 'PUT',
      body: { name: '   ' },
    });
    assert.equal(invalidSettings.status, 400);

    const updateSettings = await request('/restaurant/settings', {
      method: 'PUT',
      body: {
        name: 'Updated Test Restaurant',
        description: 'Updated description',
        address: '2 Test Lane',
        phone: '+1 555 0111',
        openingHours: '11:00-21:00',
      },
    });
    assert.equal(updateSettings.status, 200);
    assert.equal((await parseResponse(updateSettings)).data.restaurant.name, 'Updated Test Restaurant');
    const publicRestaurant = await request('/restaurant', { cookies: false });
    assert.equal((await parseResponse(publicRestaurant)).data.restaurant.name, 'Updated Test Restaurant');

    const logoDirectory = path.join(uploadsDirectory, 'logos');
    const existingLogoFiles = new Set(fs.existsSync(logoDirectory) ? fs.readdirSync(logoDirectory) : []);
    const logoData = new FormData();
    logoData.set('image', new Blob([png], { type: 'image/png' }), 'logo.png');
    const logo = await request('/restaurant/logo', { method: 'PUT', body: logoData });
    assert.equal(logo.status, 200);
    const firstLogoUrl = (await parseResponse(logo)).data.restaurant.logoUrl;
    assert.match(firstLogoUrl, /^\/uploads\/logos\//);
    const uploadedLogoFiles = fs.readdirSync(logoDirectory).filter((file) => !existingLogoFiles.has(file));
    assert.equal(uploadedLogoFiles.length, 1);
    const uploadedLogoPath = path.join(logoDirectory, uploadedLogoFiles[0]);

    // Replacing the logo removes the previous file
    const replaceLogoData = new FormData();
    replaceLogoData.set('image', new Blob([png], { type: 'image/png' }), 'logo-replacement.png');
    const replaceLogo = await request('/restaurant/logo', { method: 'PUT', body: replaceLogoData });
    assert.equal(replaceLogo.status, 200);
    const replacedLogoUrl = (await parseResponse(replaceLogo)).data.restaurant.logoUrl;
    assert.match(replacedLogoUrl, /^\/uploads\/logos\//);
    assert.notEqual(replacedLogoUrl, firstLogoUrl);
    assert.equal(fs.existsSync(uploadedLogoPath), false);

    const removeLogo = await request('/restaurant/logo', { method: 'DELETE' });
    assert.equal(removeLogo.status, 200);
    const removeLogoData = (await parseResponse(removeLogo)).data;
    assert.equal(removeLogoData.cleanupWarning, null);
    // The removal response carries the updated restaurant so the client can
    // clear the logo preview immediately
    assert.equal(removeLogoData.restaurant.logoUrl, '');
    assert.equal(Object.hasOwn(removeLogoData.restaurant, 'logoPublicId'), false);
    const replacementFiles = fs.readdirSync(logoDirectory).filter((file) => !existingLogoFiles.has(file));
    assert.equal(replacementFiles.length, 0);

    const qr = await request('/qr');
    assert.equal(qr.status, 404);
    const generatedQr = await request('/qr/generate', { method: 'POST', body: {} });
    assert.equal(generatedQr.status, 200);
    const qrMenu = (await parseResponse(generatedQr)).data.qrMenu;
    assert.equal(qrMenu.menuUrl, `${frontendOrigin}/menu`);
    assert.match(qrMenu.qrImageUrl, /^data:image\/png;base64,/);

    const analytics = await request('/analytics/dashboard');
    assert.equal(analytics.status, 200);
    const stats = (await parseResponse(analytics)).data;
    assert.equal(stats.totalFoods, 1);
    assert.equal(stats.unavailableFoods, 1);
    assert.equal(stats.totalCategories, 1);
    assert.deepEqual(stats.categoryDistribution, [{ categoryId, name: 'Seasonal Mains', count: 1 }]);
    assert.equal(stats.menuGrowth.length, 6);
    const currentMonth = new Date().toLocaleString('en', { month: 'short', year: 'numeric' });
    assert.equal(stats.menuGrowth.find((entry) => entry.month === currentMonth)?.foodsAdded, 1);
  });

  await t.test('origin validation normalizes configured FRONTEND_URL and rejects foreign origins', async () => {
    const originalFrontendUrl = process.env.FRONTEND_URL;
    const originalMenuUrl = process.env.PUBLIC_MENU_URL;
    const productionOrigin = 'https://dineflow-60nl.onrender.com';

    try {
      // FRONTEND_URL configured with a path (the deployed misconfiguration)
      process.env.FRONTEND_URL = `${productionOrigin}/menu`;
      const allowedWithPath = await request('/categories', {
        method: 'POST',
        body: {},
        origin: productionOrigin,
      });
      assert.notEqual(allowedWithPath.status, 403);
      assert.equal(allowedWithPath.status, 400); // reached validation, origin accepted

      // FRONTEND_URL with a trailing slash
      process.env.FRONTEND_URL = `${productionOrigin}/`;
      const allowedWithSlash = await request('/categories', {
        method: 'POST',
        body: {},
        origin: productionOrigin,
      });
      assert.equal(allowedWithSlash.status, 400);

      // Correctly configured FRONTEND_URL (origin only)
      process.env.FRONTEND_URL = productionOrigin;
      const allowedPlain = await request('/categories', {
        method: 'POST',
        body: {},
        origin: productionOrigin,
      });
      assert.equal(allowedPlain.status, 400);

      // A genuinely foreign origin is rejected
      const foreign = await request('/categories', {
        method: 'POST',
        body: {},
        origin: 'https://evil.example',
      });
      assert.equal(foreign.status, 403);
      assert.equal((await parseResponse(foreign)).message, 'Request origin is not allowed');

      // Same-origin requests (browser Origin equals the request's own origin)
      // are accepted even when FRONTEND_URL points elsewhere
      process.env.FRONTEND_URL = productionOrigin;
      const sameOrigin = await request('/categories', {
        method: 'POST',
        body: {},
        origin: new URL(baseUrl).origin,
      });
      assert.equal(sameOrigin.status, 400);

      // Requests without an Origin header are not blocked by the origin check
      const noOrigin = await request('/categories', { method: 'POST', body: {}, origin: null });
      assert.equal(noOrigin.status, 400);
    } finally {
      if (originalFrontendUrl === undefined) delete process.env.FRONTEND_URL;
      else process.env.FRONTEND_URL = originalFrontendUrl;
      if (originalMenuUrl === undefined) delete process.env.PUBLIC_MENU_URL;
      else process.env.PUBLIC_MENU_URL = originalMenuUrl;
    }
  });

  await t.test('QR generate, regenerate, and get tolerate equivalent PUBLIC_MENU_URL variants', async () => {
    const originalMenuUrl = process.env.PUBLIC_MENU_URL;

    try {
      // Generate with a trailing-slash variant: stored URL is canonical (no slash)
      process.env.PUBLIC_MENU_URL = `${frontendOrigin}/menu/`;
      const generated = await request('/qr/generate', { method: 'POST', body: {} });
      assert.equal(generated.status, 200);
      let qrMenu = (await parseResponse(generated)).data.qrMenu;
      assert.equal(qrMenu.menuUrl, `${frontendOrigin}/menu`);
      assert.match(qrMenu.qrImageUrl, /^data:image\/png;base64,/);

      // GET /qr succeeds when config drops the trailing slash (equivalent URL)
      process.env.PUBLIC_MENU_URL = `${frontendOrigin}/menu`;
      let fetched = await request('/qr');
      assert.equal(fetched.status, 200);
      assert.equal((await parseResponse(fetched)).data.qrMenu.menuUrl, `${frontendOrigin}/menu`);

      // GET /qr returns 409 when the config points somewhere else
      process.env.PUBLIC_MENU_URL = 'https://other.example/menu';
      fetched = await request('/qr');
      assert.equal(fetched.status, 409);

      // Regenerating against the new config updates the stored URL and clears the 409
      const regenerated = await request('/qr/generate', { method: 'POST', body: {} });
      assert.equal(regenerated.status, 200);
      qrMenu = (await parseResponse(regenerated)).data.qrMenu;
      assert.equal(qrMenu.menuUrl, 'https://other.example/menu');
      assert.match(qrMenu.qrImageUrl, /^data:image\/png;base64,/);
      fetched = await request('/qr');
      assert.equal(fetched.status, 200);
    } finally {
      if (originalMenuUrl === undefined) delete process.env.PUBLIC_MENU_URL;
      else process.env.PUBLIC_MENU_URL = originalMenuUrl;
    }
  });

  await t.test('logout revokes old session and category can be deleted after food deletion', async () => {
    const deleteFood = await request(`/foods/${foodId}`, { method: 'DELETE' });
    assert.equal(deleteFood.status, 200);
    const deleteCategory = await request(`/categories/${categoryId}`, { method: 'DELETE' });
    assert.equal(deleteCategory.status, 200);

    const logout = await request('/auth/logout', { method: 'POST', body: {} });
    assert.equal(logout.status, 200);
    // Both auth cookies must be cleared (expired) by the logout response
    const clearedCookies = logout.headers.getSetCookie();
    assert.ok(
      clearedCookies.some((value) => /^dineflow_session=;/.test(value) && /Expires=Thu, 01 Jan 1970/i.test(value)),
      'Expected dineflow_session to be cleared'
    );
    assert.ok(
      clearedCookies.some((value) => /^dineflow_csrf=;/.test(value) && /Expires=Thu, 01 Jan 1970/i.test(value)),
      'Expected dineflow_csrf to be cleared'
    );
    const oldCookie = cookieHeader;
    const sessionFromCookie = oldCookie.split('; ').find((value) => value.startsWith('dineflow_session='));
    cookieHeader = sessionFromCookie;
    const afterLogout = await request('/auth/me');
    assert.equal(afterLogout.status, 401);
  });
}, { timeout: 120000 });

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
