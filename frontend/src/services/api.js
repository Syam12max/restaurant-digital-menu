import axios from 'axios';
import { createCsrfTokenManager, installCsrfInterceptors } from './csrfClient';
import { API_BASE_URL } from './apiConfig';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

const csrfTokens = createCsrfTokenManager(async () => {
  const response = await api.get('/auth/csrf');
  return response.data.data.csrfToken;
});

export const refreshCsrfToken = csrfTokens.refresh;
export const resetCsrfToken = csrfTokens.reset;
export const ensureCsrfToken = csrfTokens.ensure;

installCsrfInterceptors(api, csrfTokens);

export default api;
