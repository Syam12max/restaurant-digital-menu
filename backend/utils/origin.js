// Shared origin normalization. Compares request origins against configured
// frontend origins by scheme + host only (origin form, no path, no trailing
// slash), so env values like "https://host/menu" or "https://host/" still
// validate the browser Origin header "https://host".

function normalizeOrigin(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const value = raw.trim();
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol)) return null;
    return url.origin.toLowerCase();
  } catch {
    return null;
  }
}

// Returns a set of allowed origin strings derived from FRONTEND_URL and
// PUBLIC_MENU_URL. Falls back to the raw (lowercased, trimmed) value when a
// variable is set but unparseable, so a malformed env value never silently
// disables origin validation.
function getAllowedOrigins(env = process.env) {
  const origins = new Set();
  for (const key of ['FRONTEND_URL', 'PUBLIC_MENU_URL']) {
    const raw = env[key];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const normalized = normalizeOrigin(raw);
    if (normalized) {
      origins.add(normalized);
    } else {
      console.warn(`[origin] ${key} is not a valid absolute URL; falling back to raw string comparison`);
      origins.add(raw.trim().toLowerCase());
    }
  }
  return origins;
}

// The request's own origin, derived from protocol + host (trust proxy is
// configured so X-Forwarded-Proto / X-Forwarded-Host are honored). A request
// whose Origin header equals its own origin is same-origin by definition and
// cannot be a cross-site (CSRF) request.
function getSelfOrigin(req) {
  const host = req.get?.('host') || req.headers?.host;
  if (!host) return null;
  return `${req.protocol}://${host}`.toLowerCase();
}

function isOriginAllowed(req, originHeader, env = process.env) {
  const selfOrigin = getSelfOrigin(req);
  const allowed = getAllowedOrigins(env);
  const normalized = normalizeOrigin(originHeader);
  if (normalized) return normalized === selfOrigin || allowed.has(normalized);
  // Unparseable Origin header: only accept it if it matches the raw fallbacks.
  const lower = originHeader.trim().toLowerCase();
  return lower === selfOrigin || allowed.has(lower);
}

module.exports = { normalizeOrigin, getAllowedOrigins, getSelfOrigin, isOriginAllowed };
