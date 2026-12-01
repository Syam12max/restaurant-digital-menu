# DineFlow API Documentation

## 1. API Conventions

All routes below are implemented unless marked otherwise. Database operations require a configured MongoDB connection.

- Base path: `/api`
- JSON response envelope:
  `{"success":true,"message":"...","data":{}}`
- Error envelope:
  `{"success":false,"message":"...","errors":[]}`
- Administrator authentication: HttpOnly `dineflow_session` cookie.
- Unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`) require matching HttpOnly CSRF cookie and `X-CSRF-Token` header.
- CORS allows the configured `FRONTEND_URL`.

## 2. Health and CSRF

### GET `/api/health`

- Auth: Public.
- Purpose: API and database readiness.
- Responses: `200` when MongoDB is connected; `503` otherwise.

### GET `/api/auth/csrf`

- Auth: Public.
- Purpose: Set an HttpOnly CSRF cookie and return its matching token in JSON.
- Response: `200` with `data.csrfToken`.

## 3. Authentication

### POST `/api/auth/login`

- Auth: CSRF token required; no existing session required.
- Body: `{ "email": "admin@example.com", "password": "..." }`
- Success: `200`, safe administrator profile, and HttpOnly session cookie. JWT is not returned to JavaScript.
- Errors: `400` invalid/missing fields, `401` invalid credentials, `429` too many attempts (rate limited per IP and email: 10 attempts per 15 minutes by default, configurable with `LOGIN_RATE_MAX` and `LOGIN_RATE_WINDOW_MS`), `503` database/auth configuration unavailable.

### POST `/api/auth/logout`

- Auth: Session cookie and CSRF token.
- Purpose: Increment the administrator session version and clear session/CSRF cookies.
- Success: `200`.
- Errors: `401` invalid session, `403` invalid CSRF token, `503` database unavailable.

### GET `/api/auth/me`

- Auth: Session cookie.
- Success: `200` safe administrator profile.
- Errors: `401` missing, expired, or revoked session.

## 4. Restaurant and Public Menu

### GET `/api/restaurant`

- Auth: Public.
- Success: `200` public fields only: name, description, logo URL, address, phone, opening hours, and menu slug.
- Errors: `404` restaurant not configured.

### GET `/api/menu`

- Auth: Public.
- Query: Optional `categoryId`, `search`.
- Success: `200` public restaurant fields, categories with foods, and food fields including the `isAvailable` status. Unavailable foods are listed with `isAvailable: false` so the menu can display availability badges.
- Errors: `400` invalid category/search value, `404` restaurant not configured.

### GET `/api/restaurant/settings`

- Auth: Session cookie.
- Success: `200` current administrator's restaurant settings.
- Errors: `401`, `404`.

### PUT `/api/restaurant/settings`

- Auth: Session cookie and CSRF token.
- Body: `name`, `description`, `address`, `phone`, `openingHours`. Each field is optional; required fields cannot be blank.
- Success: `200` updated public settings.
- Errors: `400` invalid field/value, `401`, `404`.

### PUT `/api/restaurant/logo`

- Auth: Session cookie and CSRF token.
- Request: `multipart/form-data` field `image`.
- Rules: JPEG, PNG, or WebP verified by file signature; maximum 5 MB.
- Success: `200` updated public restaurant fields.
- Errors: `400` invalid image, `401`, `503` production storage is not configured.

### DELETE `/api/restaurant/logo`

- Auth: Session cookie and CSRF token.
- Success: `200`; response may contain a storage cleanup warning.
- Errors: `401`, `404`.

## 5. Categories

### GET `/api/categories`

- Auth: Session cookie.
- Success: `200` categories for the authenticated restaurant.
- Errors: `401`.

### POST `/api/categories`

- Auth: Session cookie and CSRF token.
- Body: `{ "name": "Mains", "displayOrder": 1 }`
- Success: `201`.
- Errors: `400` invalid name/display order, `409` a category with the same name (case-insensitive) already exists, `503` database unavailable.
- Errors: `400` invalid name/order, `409` duplicate name, `401`.

### GET `/api/categories/:categoryId`

- Auth: Session cookie.
- Success: `200`.
- Errors: `400` malformed ObjectId, `401`, `404` not found/other restaurant.

### PUT `/api/categories/:categoryId`

- Auth: Session cookie and CSRF token.
- Body: Optional `name`, `displayOrder`.
- Success: `200`.
- Errors: `400`, `401`, `404`, `409` duplicate name.

### DELETE `/api/categories/:categoryId`

- Auth: Session cookie and CSRF token.
- Success: `200` only when no foods refer to the category.
- Errors: `400`, `401`, `404`, `409` foods are still assigned.

## 6. Foods and Food Images

### GET `/api/foods`

- Auth: Session cookie.
- Query: Optional `categoryId`, `search`, `isAvailable` (`true`/`false`).
- Success: `200` administrator food list including populated category name.
- Errors: `400` invalid query, `401`.

### POST `/api/foods`

- Auth: Session cookie and CSRF token.
- Request: JSON or `multipart/form-data`; `name`, `categoryId`, finite non-negative `price`, optional `description`, `isAvailable`, optional `image`.
- Image rules: JPEG, PNG, WebP signature validation; maximum 5 MB.
- Success: `201`.
- Errors: `400` validation/image, `401`, `404` category not in restaurant, `503` production Cloudinary missing.

### GET `/api/foods/:foodId`

- Auth: Session cookie.
- Success: `200`.
- Errors: `400`, `401`, `404`.

### PUT `/api/foods/:foodId`

- Auth: Session cookie and CSRF token.
- Request: JSON or `multipart/form-data` with updatable fields; optional image replaces old image.
- Success: `200`; cleanup warning may be returned if old image could not be deleted.
- Errors: `400`, `401`, `404`, `503` production Cloudinary missing.

### PATCH `/api/foods/:foodId/availability`

- Auth: Session cookie and CSRF token.
- Body: `{ "isAvailable": true }` (boolean only).
- Success: `200`.
- Errors: `400`, `401`, `404`.

### DELETE `/api/foods/:foodId/image`

- Auth: Session cookie and CSRF token.
- Success: `200`; response may include cleanup warning.
- Errors: `400`, `401`, `404`.

### DELETE `/api/foods/:foodId`

- Auth: Session cookie and CSRF token.
- Success: `200`; response may include image cleanup warning.
- Errors: `400`, `401`, `404`.

## 7. QR Management

### GET `/api/qr`

- Auth: Session cookie.
- Success: `200` stored public menu URL and PNG data URL.
- Errors: `401`, `404` not generated, `409` stored URL differs from configured URL, `503` missing URL configuration.

### POST `/api/qr/generate`

- Auth: Session cookie and CSRF token.
- Purpose: Create/replace QR PNG for server-configured `PUBLIC_MENU_URL`.
- Success: `200` QR record with URL and PNG data URL.
- Errors: `401`, `500` invalid URL/configuration or QR generation failure.

## 8. Analytics

### GET `/api/analytics/dashboard`

- Auth: Session cookie.
- Success: `200` totals, available/unavailable counts, category distribution, and six months of food additions aggregated from MongoDB.
- Errors: `401`, `503` database unavailable.

## 9. Not Implemented

- Public administrator registration.
- Standalone `/api/uploads/food-image` endpoint; food images are handled atomically through food CRUD.
- Ordering, payments, delivery, or reservations.
