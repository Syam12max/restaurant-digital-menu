import { API_ORIGIN } from './apiConfig.js';

const imageProtocols = new Set(['http:', 'https:', 'blob:', 'data:']);

export function resolveImageUrl(imageUrl, apiOrigin = API_ORIGIN) {
  if (typeof imageUrl !== 'string' || !imageUrl.trim()) return '';

  try {
    const resolved = new URL(imageUrl.trim(), `${apiOrigin}/`);
    return imageProtocols.has(resolved.protocol) ? resolved.href : '';
  } catch {
    return '';
  }
}

export function getFoodImageState(imageUrl, failedImageUrl = '', apiOrigin = API_ORIGIN) {
  const resolvedImageUrl = resolveImageUrl(imageUrl, apiOrigin);
  if (!resolvedImageUrl || resolvedImageUrl === failedImageUrl) {
    return { type: 'fallback', src: '' };
  }
  return { type: 'image', src: resolvedImageUrl };
}
