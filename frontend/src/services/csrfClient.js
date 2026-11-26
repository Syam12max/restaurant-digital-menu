const SAFE_METHODS = new Set(['get', 'head', 'options']);
const RECOVERABLE_CSRF_CODES = new Set(['CSRF_TOKEN_INVALID', 'CSRF_TOKEN_REQUIRED']);

function isReplayableRequest(config) {
  const { data } = config;
  return data == null ||
    typeof data === 'string' ||
    (typeof FormData !== 'undefined' && data instanceof FormData) ||
    (typeof Blob !== 'undefined' && data instanceof Blob);
}

export function createCsrfTokenManager(fetchToken) {
  let token = '';
  let refreshPromise = null;
  let generation = 0;

  function refresh() {
    if (refreshPromise) return refreshPromise;

    const requestGeneration = generation;
    let request;
    request = Promise.resolve()
      .then(fetchToken)
      .then((nextToken) => {
        if (typeof nextToken !== 'string' || !/^[a-f0-9]{64}$/.test(nextToken)) {
          throw new Error('Invalid CSRF token response');
        }
        if (requestGeneration === generation) token = nextToken;
        return nextToken;
      })
      .finally(() => {
        if (refreshPromise === request) refreshPromise = null;
      });
    refreshPromise = request;
    return request;
  }

  return {
    ensure() {
      return token ? Promise.resolve(token) : refresh();
    },
    refresh,
    invalidate() {
      token = '';
    },
    reset() {
      token = '';
      generation += 1;
      refreshPromise = null;
    },
  };
}

export function installCsrfInterceptors(api, csrfTokens) {
  api.interceptors.request.use(async (config) => {
    const method = (config.method || 'get').toLowerCase();
    if (!SAFE_METHODS.has(method)) {
      config.headers ||= {};
      config.headers['X-CSRF-Token'] = await csrfTokens.ensure();
    }
    return config;
  });

  api.interceptors.response.use(
    (response) => response,
    async (error) => {
      if (error.response?.status === 401) {
        csrfTokens.reset();
        return Promise.reject(error);
      }

      const config = error.config;
      const recoverableCsrfError = error.response?.status === 403 &&
        RECOVERABLE_CSRF_CODES.has(error.response?.data?.code);
      const method = (config?.method || 'get').toLowerCase();
      if (!recoverableCsrfError || !config || config._csrfRetried ||
          SAFE_METHODS.has(method) || !isReplayableRequest(config)) {
        return Promise.reject(error);
      }

      config._csrfRetried = true;
      csrfTokens.invalidate();
      try {
        // These codes are emitted by CSRF middleware before any route/controller runs.
        config.headers ||= {};
        config.headers['X-CSRF-Token'] = await csrfTokens.refresh();
        return await api.request(config);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    },
  );
}
