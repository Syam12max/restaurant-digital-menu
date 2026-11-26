const SESSION_COOKIE = 'dineflow_session';
const CSRF_COOKIE = 'dineflow_csrf';

function cookieOptions() {
  const sameSite = process.env.COOKIE_SAME_SITE || 'strict';
  const secure = process.env.NODE_ENV === 'production';
  if (sameSite === 'none' && !secure) {
    throw new Error('COOKIE_SAME_SITE=none requires NODE_ENV=production and HTTPS');
  }
  return { httpOnly: true, secure, sameSite, path: '/api' };
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(),
    maxAge: 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res) {
  const options = cookieOptions();
  res.clearCookie(SESSION_COOKIE, options);
  res.clearCookie(CSRF_COOKIE, options);
}

function setCsrfCookie(res, token) {
  res.cookie(CSRF_COOKIE, token, {
    ...cookieOptions(),
    maxAge: 24 * 60 * 60 * 1000,
  });
}

module.exports = { SESSION_COOKIE, CSRF_COOKIE, cookieOptions, setSessionCookie, clearAuthCookies, setCsrfCookie };
