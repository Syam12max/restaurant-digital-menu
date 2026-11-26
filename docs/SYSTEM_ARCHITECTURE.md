# DineFlow System Architecture

## 1. High-Level Architecture

```mermaid
flowchart LR
    Customer[Customer Browser] -->|HTTPS| Web[React Frontend]
    Admin[Administrator Browser] -->|HTTPS| Web
    Web -->|REST JSON + HttpOnly cookie + CSRF header| API[Express REST API]
    API -->|Mongoose| DB[(MongoDB)]
    API -->|Development upload| Local[Local Upload Storage]
    API -->|Production upload| Cloud[Cloudinary]
    API -->|QR generation| QR[QR Output]
```

The frontend and backend are separate applications. The browser does not connect directly to MongoDB or contain database credentials. Administrator authentication uses an HttpOnly cookie rather than browser-readable JWT storage.

## 2. Frontend Architecture

Current frontend folders include:

- `components`: reusable UI elements.
- `pages`: route-level screens.
- `layouts`: public and administrator page shells.
- `services`: Axios API functions.
- `context`: authentication state.
- `hooks`: reusable client behavior.
- `assets`: static images and icons.

Public routes:

- `/menu`

Protected routes:

- `/admin/login`
- `/admin/dashboard`
- `/admin/foods`
- `/admin/categories`
- `/admin/qr`
- `/admin/settings`

React Router enforces navigation protection, while backend middleware enforces API authorization.

## 3. Backend Architecture

Current backend folders include:

- `config`: database and external service setup.
- `models`: Mongoose schemas.
- `controllers`: request and response business logic.
- `routes`: API route definitions.
- `middleware`: authentication, validation, uploads, and errors.
- `utils`: reusable helpers.
- `uploads`: development-only image files.

Routes remain thin and delegate work to controllers and middleware.

## 4. Database Architecture

The database contains five collections:

- `admins`
- `restaurants`
- `categories`
- `foods`
- `qrmenus`

MongoDB uses ObjectIds for relationships. Referential integrity is enforced in application logic because MongoDB does not use relational foreign-key constraints.

## 5. API Communication

The frontend calls `/api/*` endpoints through a centralized Axios instance. Successful responses use a consistent success structure and failures use a consistent error structure.

All mutation endpoints validate:

- Required fields.
- Field types.
- Ownership/restaurant association.
- Related category or restaurant existence.

## 6. Authentication Flow

```mermaid
sequenceDiagram
    participant Admin as Administrator
    participant UI as React Admin
    participant API as Express API
    participant DB as MongoDB

    Admin->>UI: Enter email and password
    UI->>API: GET /api/auth/csrf
    API-->>UI: CSRF token and HttpOnly CSRF cookie
    UI->>API: POST /api/auth/login + CSRF header
    API->>DB: Find administrator
    DB-->>API: Administrator hash
    API->>API: Compare bcrypt password
    alt Valid credentials
        API-->>UI: HttpOnly session cookie and safe admin profile
        UI->>UI: Keep profile in memory
        UI-->>Admin: Open dashboard
    else Invalid credentials
        API-->>UI: 401 authentication error
        UI-->>Admin: Show login error
    end
```

The session JWT is never exposed to frontend JavaScript. Cookies use `HttpOnly`, `SameSite=Strict`, and `Secure` in production. For cross-site frontend/API deployment, `COOKIE_SAME_SITE=none` requires HTTPS. Unsafe requests must send the token returned by `/api/auth/csrf`; the server compares it with a separate HttpOnly cookie and checks the configured frontend origin. Logout increments the administrator's `authVersion`, invalidating previously issued sessions, and clears both cookies.

## 7. Image Upload Flow

```mermaid
flowchart TD
    U[Select image] --> V{Valid type and size?}
    V -->|No| E[Show validation error]
    V -->|Yes| P[Preview image]
    P --> S[Submit food or image API]
    S --> UP{Environment}
    UP -->|Development| L[Write local upload]
    UP -->|Production| C[Upload to Cloudinary]
    L --> DB[Store image URL in MongoDB]
    C --> DB
    DB --> UI[Return updated food]
```

## 8. QR Code Flow

```mermaid
flowchart LR
    A[Administrator opens QR page] --> API[POST or GET QR endpoint]
    API --> URL[Build public /menu URL]
    URL --> GEN[Generate QR image]
    GEN --> STORE[Store URL and generated metadata]
    STORE --> UI[Display QR preview]
    UI --> DL[Download PNG]
    UI --> PRINT[Print QR]
```
