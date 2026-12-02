# DineFlow Deployment Guide

This provider-neutral guide documents current environment configuration. A production hosting provider has not been selected and no deployment has been performed.

## 1. Software Requirements

- Node.js 22 or compatible supported release.
- npm.
- MongoDB locally for development or MongoDB Atlas for hosted environments.
- Modern browser.
- Cloudinary account for production image uploads.
- HTTPS and a stable public frontend URL for production.

## 2. Backend Environment

Copy `backend/.env.example` to `backend/.env` and configure:

```text
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/dineflow
JWT_SECRET=<at-least-32-random-characters>
JWT_EXPIRES_IN=1d
FRONTEND_URL=http://localhost:5173
COOKIE_SAME_SITE=strict
PUBLIC_MENU_URL=http://localhost:5173/menu
INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=<unique-strong-password>
INITIAL_ADMIN_NAME=Restaurant Administrator
RESTAURANT_NAME=Your restaurant name
RESTAURANT_ADDRESS=Your restaurant address
RESTAURANT_PHONE=Your restaurant phone
RESTAURANT_HOURS=Your opening hours
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
LOGIN_RATE_MAX=10
LOGIN_RATE_WINDOW_MS=900000
TRUST_PROXY=1
```

Never commit `.env` or use example credentials. Generate a unique `JWT_SECRET` locally (at least 32 random characters) and choose a unique initial-admin password. Do not send either value in chat or commit it. The frontend `.env.example` points `VITE_API_URL` to `http://localhost:5001/api`; backend CORS `FRONTEND_URL` must be the frontend **origin** (`http://localhost:5173`), not the API URL.

### Environment variable requirements

- Required to connect: `MONGODB_URI`.
- Required for admin login: `JWT_SECRET` (at least 32 characters). The application returns 503 for login if it is missing or too short.
- Required for initial setup: `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` (minimum 8 characters).
- Used for development CORS: `FRONTEND_URL` (defaults to `http://localhost:5173`, but configure it explicitly).
- Used for QR generation: `PUBLIC_MENU_URL`, an absolute public URL ending in `/menu`. Production requires HTTPS and rejects localhost/loopback targets; configure the deployed frontend's canonical menu URL.
- `PORT` defaults to 5001; this avoids the unrelated application occupying port 5000 in this workspace.
- Frontend `VITE_API_URL` defaults to `http://localhost:5001/api` to match the backend.
- `COOKIE_SAME_SITE` defaults to `strict`; `JWT_EXPIRES_IN` and restaurant seed fields have defaults.
- `LOGIN_RATE_MAX` (default 10) and `LOGIN_RATE_WINDOW_MS` (default 900000) control per-IP/per-email login rate limiting. The in-memory limiter suits a single API process; for multiple instances, move it to a shared store.
- `TRUST_PROXY` sets Express's `trust proxy` (for example `1` behind one nginx/CDN layer) so the rate limiter and logs see real client IPs. Leave it unset when the API is directly exposed.
- Cloudinary's three `CLOUDINARY_*` variables are optional for development, but all are required for production image uploads.

The backend validates `MONGODB_URI` when connecting, `JWT_SECRET` during login, and the initial-admin fields in the setup script. Startup currently continues listening if MongoDB connection fails; `/api/health` then returns 503.

## 3. Development Configuration

- Use `NODE_ENV=development`.
- Use `PORT=5001` for the backend in this workspace.
- Use `VITE_API_URL=http://localhost:5001/api` in `frontend/.env`.
- Use `FRONTEND_URL=http://localhost:5173`.
- Use `PUBLIC_MENU_URL=http://localhost:5173/menu`.
- Use `COOKIE_SAME_SITE=strict`. Localhost ports are same-site.
- API cookies are HttpOnly; the session cookie is not available in JavaScript.
- Development cookies have `Secure=false` because local HTTP is used.
- If all Cloudinary settings are absent, images are saved under `backend/uploads`.
- Local uploads are served by Express and excluded from Git.
- If any Cloudinary settings are provided, Cloudinary is used rather than local storage.

Start API and UI in separate terminals:

```powershell
cd backend
npm run setup:admin
npm run dev
```

```powershell
cd frontend
npm run dev
```

The health endpoint is `GET http://localhost:5001/api/health`. It returns HTTP 200 only when MongoDB is connected; otherwise it returns HTTP 503. If dependencies are not installed, install from each package lockfile before starting.

## 4. MongoDB Setup

### Local MongoDB

1. Install MongoDB Community Server for Windows from the official MongoDB download page: <https://www.mongodb.com/try/download/community>. `mongosh` is optional but useful for local inspection.
2. During installation, enable the MongoDB service, or start the service from Windows Services. Do not stop or change an existing MongoDB service without confirming it is the intended development instance.
3. Confirm the service is listening locally (default port 27017). The example local URI is `mongodb://127.0.0.1:27017/dineflow`; it contains no credentials and should only be used for a local development server.
4. Copy `backend/.env.example` to `backend/.env`; set the local URI, `PORT=5001`, and a locally generated `JWT_SECRET`.
5. Set `frontend/.env` from `frontend/.env.example`; confirm its `VITE_API_URL` is `http://localhost:5001/api`.
6. In `backend/`, run `npm run setup:admin` once with your own `INITIAL_ADMIN_EMAIL` and strong `INITIAL_ADMIN_PASSWORD`. The script creates the default restaurant if absent and stores a bcrypt hash, not the password.
7. Start the backend and frontend in separate terminals. Verify `http://localhost:5001/api/health` returns 200.

### MongoDB Atlas

1. Create an Atlas project, cluster, and least-privilege database user.
2. Restrict network access to the backend host.
3. Copy the URI provided by Atlas into `MONGODB_URI` in the backend environment. Replace Atlas placeholders only with values from your account; never share the URI or commit it.
4. Set `PORT=5001`, `FRONTEND_URL=http://localhost:5173`, and `PUBLIC_MENU_URL=http://localhost:5173/menu` for local frontend testing. The frontend `VITE_API_URL` must point to `http://localhost:5001/api`.
5. Confirm `/api/health` reports a connected database.
6. Run `npm run setup:admin` once from `backend/` with your own initial-admin credentials.

The initial-admin script creates the default restaurant if no `/menu` restaurant exists. It will not overwrite an existing administrator.

## 5. Cloudinary

1. Create or select a Cloudinary account.
2. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` only in backend environment settings.
3. Never expose the API secret through Vite variables or frontend code.
4. Backend upload handling allows JPEG, PNG, and WebP after file-signature detection and limits files to 5 MB.
5. Food and logo records save the secure image URL and Cloudinary public ID to support replacement/deletion.

When `NODE_ENV=production`, uploads fail with an explicit service error if Cloudinary credentials are absent; local filesystem storage is not used.

## 6. Production Authentication and CSRF Settings

- Set `NODE_ENV=production` and serve frontend/API over HTTPS.
- Use a unique random `JWT_SECRET` of at least 32 characters.
- Set exact `FRONTEND_URL` to the browser application's origin; CORS uses credentials and this single origin.
- Set `PUBLIC_MENU_URL` to the canonical public HTTPS URL ending in `/menu`, with no credentials, query, or fragment. Production rejects localhost and loopback addresses so printed QR codes cannot point to a developer machine.
- Use `COOKIE_SAME_SITE=strict` for same-site frontend/API deployment.
- Use `COOKIE_SAME_SITE=none` only when frontend and API are on different sites; production mode requires Secure cookies and HTTPS.
- The session and CSRF cookies are HttpOnly, SameSite protected, and scoped to `/api`; Secure is enabled in production.
- The API returns a CSRF token from `GET /api/auth/csrf`. The frontend sends it in `X-CSRF-Token` for unsafe requests.
- The server checks token equality and request origin. Logout increments the administrator auth version and expires cookies.

For browsers that block third-party cookies, deploy frontend and API on the same site rather than relying on cross-site cookies.

## 7. Frontend Deployment

The recommended V1 production arrangement is the **single-service deployment**: the Express API also serves the built React SPA, so the site, the API, and the public `/menu` share one HTTPS origin. This keeps HttpOnly `SameSite=strict` cookies, CSRF origin checks, and the QR menu URL working without any cross-site cookie configuration.

1. Build the frontend without a development `VITE_API_URL` (the bundle then uses same-origin `/api`): `npm --prefix frontend run build`.
2. On the backend host, set `SERVE_FRONTEND=true` (and optionally `FRONTEND_DIST` if `dist/` is copied elsewhere).
3. Express serves `frontend/dist` and falls back to `index.html` for `/menu` and `/admin/*` routes.
4. Set `FRONTEND_URL` to the service origin (for example `https://dineflow-xxxx.onrender.com`) and `PUBLIC_MENU_URL` to `https://dineflow-xxxx.onrender.com/menu`.

A split deployment (frontend on Netlify, API on Render) also works but requires `COOKIE_SAME_SITE=none` plus cross-origin CORS with credentials, because the API cookie is then third-party. The single-service arrangement avoids this entirely.

## 8. Backend Deployment (Render blueprint)

The repository contains a `render.yaml` blueprint for one Node web service that builds the frontend, installs backend dependencies, and starts `node backend/server.js` with a `/api/health` health check.

1. In the Render dashboard, create the service from the blueprint (New → Blueprint → select `Syam12max/restaurant-digital-menu`).
2. Set the secret environment variables in the dashboard (never in Git):
   `MONGODB_URI` (Atlas connection string), `JWT_SECRET` (32+ random characters), `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
3. After the first deploy, read the assigned service URL and set `FRONTEND_URL` and `PUBLIC_MENU_URL` (origin + `/menu`), then redeploy.
4. Allow the Render service's egress IP to reach Atlas (or allow `0.0.0.0/0` in Atlas network access for managed hosts).
5. Verify `https://<service>/api/health` returns `database: connected`.

## 9. Security Checklist

- `.env` files and local uploads are ignored by Git.
- Database and Cloudinary secrets remain backend-only.
- Initial admin password is unique and never committed.
- bcrypt password hashes only; no public administrator registration.
- HttpOnly, Secure-in-production, SameSite session cookies.
- CSRF token verification on all unsafe API methods.
- Logout invalidates the session version.
- Exact CORS origin and restaurant ownership checks.
- Actual file signatures, allowed formats, and size limit are enforced server-side.
- Generic errors do not disclose stack traces in HTTP responses.
- HTTPS and production MongoDB are enabled.

## 10. Verification Checklist

1. Open `/api/health` and verify database is connected.
2. Open `/menu` anonymously and verify public restaurant/menu data.
3. Log in and inspect that session token is not returned in JSON or localStorage.
4. Verify unsafe requests fail without a CSRF token.
5. Create/edit foods and categories and confirm persistence.
6. Upload, replace, and remove an image; verify Cloudinary assets are cleaned up.
7. Generate and scan QR; verify it opens the configured public `/menu`.
8. Save settings and verify public menu updates.
9. Verify dashboard values/charts reflect MongoDB content.
10. Log out and confirm the previous session is rejected.
11. Test responsive behavior at mobile, tablet, and desktop sizes.

Production deployment, live Atlas connectivity, and Cloudinary credentials remain unverified until a provider and accounts are selected.
