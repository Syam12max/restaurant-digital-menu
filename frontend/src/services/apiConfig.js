const configuredApiUrl = import.meta.env?.VITE_API_URL;
export const API_BASE_URL = configuredApiUrl ||
  (typeof window !== 'undefined' ? '/api' : 'http://localhost:5001/api');
export const API_ORIGIN = new URL(API_BASE_URL, 'http://localhost').origin;
