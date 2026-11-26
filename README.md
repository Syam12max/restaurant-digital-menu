# DineFlow

DineFlow is a single-restaurant digital menu and management system. Customers browse a public responsive menu at `/menu`; an administrator manages foods, categories, restaurant details, images, QR access, and database-backed menu analytics.

## Version 1 Features

- Public menu with search, category filtering, food availability, and restaurant contact information.
- Administrator login with bcrypt password hashing, HttpOnly cookie sessions, CSRF protection, and revocable sessions.
- Protected food and category management.
- Food and restaurant logo uploads with content-signature validation.
- Cloudinary storage in production and local uploads during development.
- QR code preview, download, printing, and public link copying.
- Restaurant settings.
- Database-derived dashboard statistics and Recharts visualizations.
- Responsive layouts with custom CSS.

Payments, ordering, delivery, reservations, and public administrator registration are not included.

## Technology

- Frontend: React, Vite, JavaScript, React Router, Axios, Recharts, custom CSS.
- Backend: Node.js, Express, Mongoose, MongoDB.
- Authentication: bcryptjs, JWT in HttpOnly cookies, CSRF double-submit protection.
- Images: Cloudinary in production; local development uploads.
- QR: `qrcode`.
- Tests: Node test runner and in-memory MongoDB integration tests.

## Project Structure

```text
frontend/
  src/
    components/
    context/
    layouts/
    pages/
    services/
    styles/
backend/
  config/
  controllers/
  middleware/
  models/
  routes/
  scripts/
  tests/
  utils/
  uploads/             # Development-only, ignored by Git
docs/
```

## Development Setup

Requirements: Node.js, npm, and MongoDB locally or MongoDB Atlas.

1. Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.
2. Configure `MONGODB_URI`, `JWT_SECRET` (at least 32 random characters), `INITIAL_ADMIN_EMAIL`, and a strong `INITIAL_ADMIN_PASSWORD` in the backend environment. Set `PORT=5001`; port 5000 is occupied by another local application in the current workspace.
3. Use `FRONTEND_URL=http://localhost:5173`, `COOKIE_SAME_SITE=strict`, and `PUBLIC_MENU_URL=http://localhost:5173/menu` for local development. Set frontend `VITE_API_URL=http://localhost:5001/api` to match.
4. Start MongoDB.
5. In a terminal:

```powershell
cd backend
npm install
npm run setup:admin
npm run dev
```

6. In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

7. Open `http://localhost:5173/menu` or `http://localhost:5173/admin/login`.

The setup script creates the initial restaurant record if needed and stores only a bcrypt password hash. It prevents duplicate initial administrators. Do not leave example credentials or commit `.env` files. For local MongoDB and Atlas instructions, see [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

## Authentication and Cookies

In development, the API issues HttpOnly cookies with `Secure=false` and `SameSite=Strict`, suitable for the local Vite and API origins. In production, run behind HTTPS; cookies become `Secure`. Same-site frontend/API hosting should use `COOKIE_SAME_SITE=strict`. If hosted on different sites, use `COOKIE_SAME_SITE=none` only with HTTPS. Unsafe requests require the CSRF token returned by `/api/auth/csrf`.

The frontend does not store a JWT in localStorage or expose it to JavaScript.

## Image Storage

Development without Cloudinary stores validated image files under `backend/uploads`, served by the backend and ignored by Git. Production uploads require `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; production falls back to no local storage and rejects uploads if these are missing.

Allowed formats are JPEG, PNG, and WebP, detected from file contents, with a 5 MB maximum.

## Validation

```powershell
cd backend
npm test
npm audit

cd ..\frontend
npm run lint
npm run build
```

The first backend test run downloads the MongoDB binary used by `mongodb-memory-server`.

## Environment and Deployment

See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for MongoDB, Cloudinary, cookie security, and provider-neutral deployment guidance. Hosting providers and production credentials have not been selected.

## Documentation

Project requirements, architecture, API contracts, test cases, database model, modules, workflows, and current progress are documented in [docs/](docs/).
