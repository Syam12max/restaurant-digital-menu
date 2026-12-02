const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Runtime smoke check for the same-origin production deployment: with
// SERVE_FRONTEND=true the Express app serves the built SPA, the API stays
// reachable under /api, and unknown GET routes fall back to index.html for
// React Router.

let mongo;
let server;
let baseUrl;
let distDir;

test('SPA serving and same-origin API smoke check', async () => {
  process.env.NODE_ENV = 'test';
  process.env.SERVE_FRONTEND = 'true';

  // A minimal built-frontend stand-in: a real `vite build` output is just
  // index.html plus static assets, so a temp directory with index.html is
  // sufficient to verify the serving behavior.
  distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dineflow-dist-'));
  const indexHtml = '<!doctype html><html><head><title>DineFlow smoke</title></head><body><div id="root"></div><script src="/assets/app.js"></script></body></html>';
  fs.writeFileSync(path.join(distDir, 'index.html'), indexHtml);
  fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(distDir, 'assets', 'app.js'), 'console.log("smoke");');
  process.env.FRONTEND_DIST = distDir;

  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const app = require('../server');
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  baseUrl = origin;

  // Built SPA index is served at the root
  const index = await fetch(`${origin}/`);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(await index.text(), /<div id="root">/);

  // Static assets are served from the dist directory
  const asset = await fetch(`${origin}/assets/app.js`);
  assert.equal(asset.status, 200);
  assert.match(await asset.text(), /smoke/);

  // Unknown GET routes fall back to index.html for React Router
  const spaRoute = await fetch(`${origin}/admin/dashboard`);
  assert.equal(spaRoute.status, 200);
  assert.match(await spaRoute.text(), /<div id="root">/);

  // The API remains reachable same-origin and reports database health
  const health = await fetch(`${origin}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).data.database, 'connected');

  // Unknown API routes still return the API 404 JSON, not index.html
  const apiNotFound = await fetch(`${origin}/api/does-not-exist`);
  assert.equal(apiNotFound.status, 404);
  const apiBody = await apiNotFound.json();
  assert.equal(apiBody.success, false);

  // Non-GET requests to non-API routes are not swallowed by the SPA fallback
  const spaPost = await fetch(`${origin}/admin/dashboard`, { method: 'POST' });
  assert.equal(spaPost.status, 404);

  // Same-origin POST to the API is accepted by the origin check (no 403)
  const csrf = await fetch(`${origin}/api/auth/csrf`);
  assert.equal(csrf.status, 200);
  const token = (await csrf.json()).data.csrfToken;
  const sessionCookie = csrf.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ');
  const login = await fetch(`${origin}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: sessionCookie, 'X-CSRF-Token': token, Origin: origin },
    body: JSON.stringify({ email: 'smoke@example.test', password: 'irrelevant' }),
  });
  assert.equal(login.status, 401); // rejected for credentials, not for origin (403)
}, { timeout: 120000 });

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (mongo) await mongo.stop();
  if (distDir) fs.rmSync(distDir, { recursive: true, force: true });
});
