import assert from 'node:assert/strict';
import test from 'node:test';
import axios, { AxiosError } from 'axios';
import { createCsrfTokenManager, installCsrfInterceptors } from '../src/services/csrfClient.js';

const firstToken = 'a'.repeat(64);
const refreshedToken = 'b'.repeat(64);

function response(config, data, status = 200) {
  return {
    config,
    data,
    headers: {},
    status,
    statusText: status === 201 ? 'Created' : 'OK',
    request: {},
  };
}

function rejectWithCsrfError(config, code = 'CSRF_TOKEN_INVALID') {
  const errorResponse = response(config, {
    success: false,
    message: 'Invalid CSRF token',
    code,
  }, 403);
  return Promise.reject(new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, null, errorResponse));
}

function createClient(adapter) {
  const client = axios.create({ baseURL: 'http://localhost:5001/api', withCredentials: true });
  const csrfTokens = createCsrfTokenManager(async () => {
    const result = await client.get('/auth/csrf');
    return result.data.data.csrfToken;
  });
  installCsrfInterceptors(client, csrfTokens);
  client.defaults.adapter = adapter;
  return client;
}

test('concurrent unsafe requests share one CSRF token fetch', async () => {
  let tokenRequests = 0;
  const sentTokens = [];
  const client = createClient(async (config) => {
    if (config.url === '/auth/csrf') {
      tokenRequests += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return response(config, { data: { csrfToken: firstToken } });
    }
    sentTokens.push(config.headers.get('X-CSRF-Token'));
    return response(config, { success: true }, 201);
  });

  await Promise.all([
    client.post('/categories', { name: 'not persisted' }),
    client.post('/foods', { name: 'not persisted' }),
  ]);

  assert.equal(tokenRequests, 1);
  assert.deepEqual(sentTokens, [firstToken, firstToken]);
});

test('a stale-token rejection refreshes and retries the request once', async () => {
  let tokenRequests = 0;
  const sentTokens = [];
  const client = createClient(async (config) => {
    if (config.url === '/auth/csrf') {
      tokenRequests += 1;
      const token = tokenRequests === 1 ? firstToken : refreshedToken;
      return response(config, { data: { csrfToken: token } });
    }
    sentTokens.push(config.headers.get('X-CSRF-Token'));
    if (sentTokens.length === 1) return rejectWithCsrfError(config);
    return response(config, { success: true }, 201);
  });

  const result = await client.post('/categories', { name: 'not persisted' });

  assert.equal(result.status, 201);
  assert.equal(tokenRequests, 2);
  assert.deepEqual(sentTokens, [firstToken, refreshedToken]);
});

test('a missing-cookie rejection refreshes and retries the request once', async () => {
  let tokenRequests = 0;
  let postAttempts = 0;
  const client = createClient(async (config) => {
    if (config.url === '/auth/csrf') {
      tokenRequests += 1;
      const token = tokenRequests === 1 ? firstToken : refreshedToken;
      return response(config, { data: { csrfToken: token } });
    }
    postAttempts += 1;
    if (postAttempts === 1) return rejectWithCsrfError(config, 'CSRF_TOKEN_REQUIRED');
    return response(config, { success: true }, 201);
  });

  const result = await client.post('/categories', { name: 'not persisted' });

  assert.equal(result.status, 201);
  assert.equal(tokenRequests, 2);
  assert.equal(postAttempts, 2);
});

test('concurrent stale-token rejections share one refresh and retry safely', async () => {
  let tokenRequests = 0;
  let refreshStarted;
  let releaseRefresh;
  const refreshStartedPromise = new Promise((resolve) => { refreshStarted = resolve; });
  const refreshGate = new Promise((resolve) => { releaseRefresh = resolve; });
  const attempts = new Map();
  const retryTokens = [];
  const client = createClient(async (config) => {
    if (config.url === '/auth/csrf') {
      tokenRequests += 1;
      if (tokenRequests === 1) return response(config, { data: { csrfToken: firstToken } });
      refreshStarted();
      await refreshGate;
      return response(config, { data: { csrfToken: refreshedToken } });
    }
    const count = (attempts.get(config.url) || 0) + 1;
    attempts.set(config.url, count);
    if (count === 1) return rejectWithCsrfError(config);
    retryTokens.push(config.headers.get('X-CSRF-Token'));
    return response(config, { success: true }, 201);
  });

  const requests = Promise.all([
    client.post('/categories', { name: 'not persisted' }),
    client.post('/foods', { name: 'not persisted' }),
  ]);
  await refreshStartedPromise;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(tokenRequests, 2);
  releaseRefresh();
  await requests;

  assert.deepEqual([...attempts.values()], [2, 2]);
  assert.deepEqual(retryTokens, [refreshedToken, refreshedToken]);
});

test('generic 403 responses are not retried', async () => {
  let tokenRequests = 0;
  let postAttempts = 0;
  const client = createClient(async (config) => {
    if (config.url === '/auth/csrf') {
      tokenRequests += 1;
      return response(config, { data: { csrfToken: firstToken } });
    }
    postAttempts += 1;
    const errorResponse = response(config, {
      success: false,
      message: 'Request origin is not allowed',
      code: 'ORIGIN_NOT_ALLOWED',
    }, 403);
    return Promise.reject(new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, null, errorResponse));
  });

  await assert.rejects(
    client.post('/categories', { name: 'not persisted' }),
    (error) => error.response?.status === 403 && error.response?.data?.code === 'ORIGIN_NOT_ALLOWED',
  );
  assert.equal(tokenRequests, 1);
  assert.equal(postAttempts, 1);
});

test('malformed token responses are rejected', async () => {
  const manager = createCsrfTokenManager(async () => 'not-a-token');
  await assert.rejects(manager.ensure(), /Invalid CSRF token response/);
});
