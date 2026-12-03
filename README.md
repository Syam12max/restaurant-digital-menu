# DineFlow – Restaurant Digital Menu

A responsive digital menu and restaurant management system built with React, Node.js, Express, and MongoDB.

DineFlow allows restaurant customers to browse a digital menu using a public URL or QR code. Restaurant administrators can securely manage food items, categories, restaurant information, food images, and menu analytics through an admin dashboard.

> **Project status:** Version 1 development is complete and automated tests pass. Production hosting, live MongoDB Atlas connectivity, Cloudinary production uploads, and real-device QR verification are pending.

---

## Features

### Customer-facing digital menu
- Responsive, mobile-first menu interface.
- Browse food items by category.
- Search menu items.
- Display food availability and prices, with an availability badge per item (unavailable items are shown greyed out).
- View restaurant information and contact details.
- Access the menu through a public URL or QR code.

### Admin dashboard
- Secure administrator login.
- Add, edit, and delete food items.
- Create, update, and delete categories.
- Update food prices and availability.
- Upload and manage food images.
- Configure restaurant information and logo.
- Generate, preview, download, and print QR codes.
- View database-backed dashboard statistics and charts.

### Security
- Password hashing using bcrypt.
- JWT-based authentication using HttpOnly cookies.
- CSRF double-submit token protection.
- Login rate limiting (10 attempts per 15 minutes per IP and email, configurable).
- Case-insensitive duplicate category protection independent of database indexes.
- Revocable administrator sessions.
- Protected administrative API routes.
- Server-side input validation.
- Image content-signature validation.
- Production image storage using Cloudinary.

### Image management
- Local image storage during development.
- Cloudinary storage in production.
- JPEG, PNG, and WebP support.
- Maximum image size: 5 MB.
- Image replacement and deletion support.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| Routing | React Router |
| HTTP Client | Axios |
| Charts | Recharts |
| Styling | Custom CSS |
| Backend | Node.js, Express |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs, HttpOnly Cookies |
| Security | CSRF protection, input validation |
| Image Storage | Cloudinary |
| QR Code | qrcode |
| Testing | Node.js Test Runner, mongodb-memory-server |
| Linting | Oxlint |

---

## Project Architecture

```text
restaurant-digital-menu/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── styles/
│   │   └── App.jsx
│   ├── tests/
│   ├── package.json
│   └── .env.example
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── tests/
│   ├── utils/
│   ├── server.js
│   ├── package.json
│   └── .env.example
│
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── DATABASE_DESIGN.md
│   ├── DEPLOYMENT_GUIDE.md
│   ├── PROJECT_OVERVIEW.md
│   ├── REQUIREMENTS.md
│   └── SYSTEM_ARCHITECTURE.md
│
├── .gitignore
└── README.md
```

---

## Getting Started

### Prerequisites

Install the following:

- Node.js 22 or a compatible supported release.
- npm.
- MongoDB Community Server or MongoDB Atlas.
- Git.

### 1. Clone the repository

```bash
git clone https://github.com/Syam12max/restaurant-digital-menu.git
cd restaurant-digital-menu
```

### 2. Configure backend environment

Open a terminal in the project root:

```powershell
Copy-Item backend/.env.example backend/.env
```

Open `backend/.env` and configure:

```env
PORT=5001
NODE_ENV=development

MONGODB_URI=mongodb://127.0.0.1:27017/dineflow

JWT_SECRET=your_long_random_secret_at_least_32_characters
JWT_EXPIRES_IN=1d

FRONTEND_URL=http://localhost:5173
COOKIE_SAME_SITE=strict

PUBLIC_MENU_URL=http://localhost:5173/menu

INITIAL_ADMIN_EMAIL=admin@example.com
INITIAL_ADMIN_PASSWORD=your_unique_strong_password
INITIAL_ADMIN_NAME=Restaurant Administrator

RESTAURANT_NAME=DineFlow Restaurant

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

Use your own secure credentials. Never commit `.env` files or share database connection strings and API secrets.

### 3. Configure frontend environment

```powershell
Copy-Item frontend/.env.example frontend/.env
```

The frontend environment should contain:

```env
VITE_API_URL=http://localhost:5001/api
```

### 4. Install backend dependencies

```powershell
cd backend
npm install
```

### 5. Create the initial administrator

After MongoDB is running and backend environment variables are configured:

```powershell
npm run setup:admin
```

The setup script creates the initial administrator and default restaurant record when required. Administrator passwords are stored as bcrypt hashes.

### 6. Start the backend

```powershell
npm run dev
```

Backend development server:

```text
http://localhost:5001
```

Health endpoint:

```text
http://localhost:5001/api/health
```

### 7. Start the frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the application:

| Page | Local URL |
|---|---|
| Public Menu | http://localhost:5173/menu |
| Admin Login | http://localhost:5173/admin/login |

---

## Environment Variables

### Backend

| Variable | Purpose |
|---|---|
| `PORT` | Backend server port |
| `NODE_ENV` | Application environment |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing secret |
| `JWT_EXPIRES_IN` | JWT expiration |
| `FRONTEND_URL` | Allowed frontend origin |
| `COOKIE_SAME_SITE` | Cookie SameSite policy |
| `PUBLIC_MENU_URL` | Public menu URL used for QR generation |
| `INITIAL_ADMIN_EMAIL` | Initial administrator email |
| `INITIAL_ADMIN_PASSWORD` | Initial administrator password |
| `INITIAL_ADMIN_NAME` | Initial administrator name |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

### Frontend

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Backend API base URL |

Keep private credentials exclusively in the backend environment. Never expose Cloudinary secrets or JWT signing secrets through frontend variables.

---

## Authentication and Security

DineFlow implements:

- bcrypt password hashing.
- JWT authentication using HttpOnly cookies.
- CSRF protection for unsafe API requests.
- Session revocation on logout.
- Protected administrator routes.
- Exact frontend-origin CORS configuration.
- Server-side request and image validation.

The frontend does not store authentication tokens in localStorage.

In production:
- Use HTTPS.
- Set `NODE_ENV=production`.
- Use a strong, unique JWT secret.
- Configure the correct frontend origin.
- Configure a public HTTPS menu URL ending in `/menu`.
- Use `COOKIE_SAME_SITE=strict` for same-site hosting.
- Use `COOKIE_SAME_SITE=none` only when cross-site hosting requires it, with HTTPS.

---

## Testing and Code Quality

### Backend tests

```powershell
cd backend
npm test
npm audit
```

Replica-set transaction tests can be run separately:

```powershell
cd backend
npm run test:transactions
```

These tests start a local, isolated in-memory MongoDB replica set, connect Mongoose to its generated loopback URI, and drop the per-run test database during cleanup. They do not read `MONGODB_URI` or use an application-configured database. Never point tests at production MongoDB: transaction tests insert and remove test documents, and production data must remain outside the test lifecycle.

### Frontend tests

```powershell
cd frontend
npm test
```

### Frontend lint

```powershell
npm run lint
```

### Production build

```powershell
npm run build
```

The current automated test results from the development workspace:

| Check | Result |
|---|---:|
| Backend tests | 20 passed |
| Frontend tests | 10 passed |
| Frontend lint | 0 warnings, 0 errors |
| Frontend production build | Passed |

These results describe the tested development workspace, not a live production deployment.

---

## Production Deployment

Production deployment requires:

1. MongoDB Atlas database configuration.
2. Backend hosting with production environment variables.
3. Cloudinary account and backend-only credentials.
4. Frontend hosting with the production API URL.
5. HTTPS configuration.
6. Production QR code URL configuration.
7. Live API, database, authentication, image upload, and mobile QR verification.

The detailed deployment instructions are available here:

[Deployment Guide](docs/DEPLOYMENT_GUIDE.md)

**Production deployment has not yet been completed.** Hosting providers and production credentials still need to be configured.

---

## Project Scope

This version focuses on a single-restaurant digital menu and administrator management.

The following features are outside the current scope:

- Online payments.
- Customer ordering.
- Food delivery.
- Table reservations.
- Public administrator registration.

---

## Documentation

Additional technical documentation:

- [Project Overview](docs/PROJECT_OVERVIEW.md)
- [Requirements](docs/REQUIREMENTS.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Module Documentation](docs/MODULE_DOCUMENTATION.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Test Cases](docs/TEST_CASES.md)
- [Workflow](docs/WORKFLOW.md)

---

## Author

**Syam12max**

GitHub: https://github.com/Syam12max

Repository: https://github.com/Syam12max/restaurant-digital-menu

---

*DineFlow – A simple, secure, and responsive digital menu experience for restaurants.*
