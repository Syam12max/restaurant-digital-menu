# DineFlow Module Documentation

This describes the current Version 1 implementation. Production deployment and live external service integrations are not verified.

## 1. Customer Website

**Objective:** Provide a public menu at `/menu` without administrator authentication.

**Features:** Restaurant details, available foods, category navigation, name/description search, food images, prices, availability, responsive layout, loading/error/empty states.

**Inputs:** Public menu API response and optional category/search filters.

**Processing:** The React page fetches public restaurant/menu data; the API only returns available foods and public fields.

**Outputs:** Public restaurant profile and menu cards.

**Dependencies:** React Router, Axios, public restaurant/menu endpoints, Restaurant/Category/Food records.

**Acceptance criteria:** Anonymous access succeeds; unavailable food and private image storage identifiers are excluded by the API; search and category query filters are supported. Backend integration tests verified public filtering and privacy; browser rendering/responsive behavior remains unverified.

## 2. Admin Authentication

**Objective:** Permit only the initial administrator to access management APIs.

**Features:** bcrypt password verification, HttpOnly JWT session cookie, CSRF token protection, protected React/API routes, logout, session revocation.

**Inputs:** Administrator email/password and CSRF token for unsafe requests.

**Processing:** Login verifies the password hash and issues a cookie. Middleware checks signature, administrator existence, auth version, and restaurant ownership. Logout increments `authVersion` and expires cookies.

**Outputs:** Safe administrator profile or explicit authentication/authorization error.

**Dependencies:** Admin collection, bcryptjs, JWT secret, cookie parser, CSRF middleware.

**Acceptance criteria:** Valid and invalid login, missing/invalid session, CSRF rejection, and logout revocation were verified by tests. Browser-level login flow and initial-admin setup script were not tested.

## 3. Food Management

**Objective:** Maintain menu items for the administrator's restaurant.

**Features:** Create/read/update/delete food, availability updates, category association, image upload/replacement/removal.

**Inputs:** Name, description, finite non-negative price, category, availability, optional image.

**Processing:** Controllers validate fields, category ownership, and file signature before persisting records; old image cleanup occurs after record updates.

**Outputs:** Updated food records and changes reflected in the public menu.

**Dependencies:** Category, Food, Restaurant, authenticated APIs, image storage.

**Acceptance criteria:** Integration tests verified creation, reads, invalid/negative price rejection, availability, cross-restaurant category rejection, and image replacement/removal. Missing fields, oversized uploads, production Cloudinary cleanup, and browser form interactions remain unverified.

## 4. Category Management

**Objective:** Organize foods into restaurant-owned categories.

**Features:** Create/read/update/delete and display ordering.

**Inputs:** Category name and optional non-negative integer display order.

**Processing:** The API checks restaurant scope and uniqueness. Deletion returns conflict while assigned foods exist.

**Outputs:** Updated category list.

**Dependencies:** Category and Food collections.

**Acceptance criteria:** Integration tests verified create, duplicate rejection, update, restaurant boundary checks, blocked deletion while used, and deletion after foods are removed.

## 5. QR Code Management

**Objective:** Provide a scannable public menu URL.

**Features:** Generate/refresh QR, preview, PNG download, browser print, copy public link.

**Inputs:** Server-side `PUBLIC_MENU_URL`; request body does not select a URL.

**Processing:** The backend validates an absolute public `/menu` URL, generates a PNG data URL, and stores the QR record.

**Outputs:** QR record, public menu URL, and PNG preview.

**Dependencies:** QRMenu model, `qrcode`, configured public URL.

**Acceptance criteria:** The integration test verified generation uses the configured URL and returns a PNG. Browser download/print/copy and phone scanning remain unverified.

## 6. Image Management

**Objective:** Store and manage food and restaurant-logo images safely.

**Features:** File preview in the management UI, upload, replacement, deletion; Cloudinary for configured production deployment and local filesystem in development.

**Inputs:** Multipart image file, maximum 5 MB.

**Processing:** The server checks actual file signatures; only JPEG, PNG, and WebP are accepted. It records URL and storage public ID, then attempts safe cleanup after replacement/deletion.

**Outputs:** Image URL and storage identifier for administrators; public menu only receives image URL.

**Dependencies:** Multer memory upload, `file-type`, local storage or Cloudinary, Food/Restaurant records.

**Acceptance criteria:** Integration tests verified content-signature validation, a valid local upload, replacement cleanup, invalid file rejection, and deletion. Oversize-limit behavior and Cloudinary credentials/operations remain unverified.

## 7. Analytics Dashboard

**Objective:** Present current menu metrics without sample data.

**Features:** Food/category totals, available/unavailable counts, category distribution, six-month food additions chart.

**Inputs:** MongoDB Food and Category records.

**Processing:** The analytics API aggregates current database records; Recharts renders the response.

**Outputs:** Statistic cards and chart series.

**Dependencies:** MongoDB aggregation, authenticated analytics API, Recharts.

**Acceptance criteria:** Integration tests verified endpoint totals, availability counts, category count, and six-month series length. Browser chart rendering and visual accuracy remain unverified.

## 8. Restaurant Settings

**Objective:** Maintain restaurant identity shown publicly.

**Features:** Name, description, address, phone, opening hours, logo.

**Inputs:** Validated settings fields and optional logo upload.

**Processing:** Protected APIs scope updates to the authenticated administrator's restaurant; public APIs expose only public fields.

**Outputs:** Updated settings visible in public restaurant/menu responses.

**Dependencies:** Restaurant model, authentication, image storage.

**Acceptance criteria:** Integration tests verified settings updates, blank-name rejection, logo upload/removal, and public restaurant data. Full browser form behavior and real Cloudinary operations remain unverified.
