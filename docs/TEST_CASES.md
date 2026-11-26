# DineFlow Test Cases

## Status Convention

**Passed** means actually executed and passed. **Not run** means no test was executed for that exact scenario; implementation alone does not count as a pass. **Blocked** means a required external account/configuration was unavailable. Phase 16 used a local MongoDB verification database and browser checks; Atlas and production hosting remain unverified.

| Test ID | Test Scenario | Test Steps | Expected Result | Priority | Status |
|---|---|---|---|---|---|
| AUTH-001 | Valid administrator login | Submit test admin email and correct password | 200; safe profile and HttpOnly session cookie, no token in JSON | High | Passed |
| AUTH-002 | Invalid password | Submit test admin email and incorrect password | 401 without account disclosure | High | Passed |
| AUTH-003 | Unknown administrator | Submit an unregistered email | 401 without account disclosure | High | Not run |
| AUTH-004 | Missing/invalid login fields | Submit absent or malformed login values | 400 validation response | High | Not run |
| AUTH-005 | Password storage | Inspect Phase 16 test admin record | bcrypt hash exists; plaintext absent | High | Passed |
| AUTH-006 | Initial administrator setup | Run setup script against the dedicated local verification database; repeat for idempotence | Restaurant and hashed first admin created; duplicate prevented | High | Passed |
| AUTH-007 | Login after logout | Log in, log out, submit invalid login, then log in again | CSRF token is refreshed; invalid login returns 401 and valid login succeeds | High | Passed (browser) |
| PROT-001 | Protected API without session | Request categories without session cookie | 401 | High | Passed |
| PROT-002 | Protected API with invalid session | Send malformed JWT cookie | 401 | High | Passed |
| PROT-003 | CSRF enforcement | POST without matching CSRF cookie/header | 403 | High | Passed |
| PROT-004 | CSRF token acquisition | Request `/api/auth/csrf` | 200 token and CSRF cookie | High | Passed |
| PROT-005 | Logout revocation | Log out, then reuse old session | Old session rejected | High | Passed |
| PROT-006 | Browser protected route | Open admin route after logout | Redirects to login and denies access | High | Passed (browser) |
| PROT-007 | Session restoration API outage | Open protected route while database API returns 503 | Login page displays session verification error | High | Passed (browser smoke) |
| FOOD-001 | Create and read food | Create food, request list and item by ID | 201; reads return saved record | High | Passed |
| FOOD-002 | Missing required food fields | Submit incomplete food payload | 400 validation response | High | Not run |
| FOOD-003 | Invalid and negative price | Submit `NaN`, `Infinity`, and negative values | 400; no invalid food saved | High | Passed |
| FOOD-004 | Availability type validation | Submit non-boolean availability value | 400 | High | Passed |
| FOOD-005 | Update food | Update food through API | 200 and saved values returned | High | Passed |
| FOOD-006 | Availability update | Mark food unavailable and fetch public menu | Food excluded from public menu | High | Passed |
| FOOD-007 | Delete food | Delete existing food | 200 and record removed | High | Passed |
| FOOD-008 | Unknown food ID | Request/delete unknown valid ObjectId | 404 | Medium | Not run |
| FOOD-009 | Restaurant/category boundary | Use a category from another restaurant | Food creation rejected; foreign category hidden | High | Passed |
| CAT-001 | Category CRUD | Create, retrieve, update, and delete an unused category | Records persist and update correctly | High | Passed |
| CAT-002 | Duplicate category | Create duplicate restaurant category | 409 | High | Passed |
| CAT-003 | Delete category in use | Delete category assigned to a food | 409; category retained | High | Passed |
| CAT-004 | Cross-restaurant category access | Request another restaurant's category | 404 | High | Passed |
| IMG-001 | Upload valid image | Upload JPEG/PNG/WebP under 5 MB | Image URL and public ID saved | High | Passed |
| IMG-002 | Spoofed image metadata | Use misleading extension/MIME with valid signature | Actual format determines acceptance | High | Passed |
| IMG-003 | Invalid image content | Upload non-image bytes with image MIME | 400; no image association | High | Passed |
| IMG-004 | Oversized image | Upload file larger than 5 MB | 400 and no mutation | High | Not run |
| IMG-005 | Replace existing image | Replace image and check old local file | New URL saved; old file removed | Medium | Passed |
| IMG-006 | Delete food image | Delete associated image | URL/public ID cleared | Medium | Passed |
| IMG-007 | Browser image preview | Select a valid PNG in food management and submit | Preview shown and local image upload succeeds | Medium | Passed (browser) |
| IMG-008 | Production Cloudinary | Upload/replace/delete with real credentials | Cloud asset lifecycle works | High | Blocked (no account/credentials supplied) |
| QR-001 | Generate QR | Generate using configured public menu URL | PNG URL/data and exact public `/menu` URL returned | High | Passed |
| QR-002 | QR read before generation | Fetch QR before creation | 404 | Medium | Passed |
| QR-003 | Download/print/copy QR | Use admin QR controls in browser | PNG downloads, print works, URL copies | Medium | Not run |
| QR-004 | Scan QR on phone | Scan generated code with mobile device | Opens configured public menu | High | Not run |
| MENU-001 | Anonymous public menu | Request menu without session | Public restaurant and available menu returned | High | Passed |
| MENU-002 | Search public menu | Search by food name | Matching food returned | High | Passed |
| MENU-003 | Category menu filter | Request menu by category ID | Matching available food returned | High | Passed |
| MENU-004 | Unavailable food exclusion | Mark food unavailable and request menu | Food/category not exposed as available | High | Passed |
| MENU-005 | Public field privacy | Inspect public restaurant/food fields | Private image IDs/admin data absent | High | Passed |
| MENU-006 | Customer UI interaction | Search by food name and filter by category in browser | Matching menu card remains visible | High | Passed (browser) |
| ANA-001 | Dashboard analytics API | Create test data and request analytics | DB-derived totals/counts returned | High | Passed |
| ANA-002 | Analytics chart | Render dashboard with a database-backed food/category | Category chart and six-month series render from API data | Medium | Passed (browser) |
| ANA-003 | Analytics aggregation scoping | Query category distribution and current-month food additions for logged-in restaurant | Aggregations match persisted data and restaurant ObjectId | High | Passed (integration regression test and browser API) |
| SET-001 | Restaurant settings update | Update valid settings | 200; updated settings returned | High | Passed |
| SET-002 | Invalid settings | Submit blank restaurant name | 400 validation response | High | Passed |
| SET-003 | Logo upload/removal | Upload then delete local logo | URL saved then cleared safely | Medium | Passed |
| VAL-001 | Non-object JSON request body | Submit JSON `null` to category creation | 400; no server error | High | Passed |
| VAL-002 | Invalid ObjectId | Submit malformed identifier | 400 validation response | High | Not run |
| ERR-001 | Database unavailable | Start server without reachable MongoDB; request health/API | Health and DB routes fail promptly with 503 | High | Not run |
| ERR-002 | External storage failure | Cause Cloudinary/local storage failure | Explicit error/warning; no false success | High | Not run |
| ERR-003 | API readiness without MongoDB | Run API app with disconnected Mongoose and request CSRF, health, and a DB route | 200 for CSRF; 503 for health and DB route | High | Passed |
| ERR-004 | Startup without database URI | Run `npm start` with `MONGODB_URI` unset; request a database-dependent API | Server logs configuration issue, remains listening; API returns 503 | High | Passed |
| SEC-001 | Safe authentication profile | Inspect login/current-admin payload | No password hash, JWT, or auth version exposed | High | Passed |
| SEC-002 | CSRF and cookie policy | Inspect production cookie settings and unsafe requests | HttpOnly/Secure production cookie and CSRF enforced | High | Passed (unit/integration) |
| SEC-003 | CORS origin policy | Request API from unauthorized browser origin | Unauthorized origin blocked | Medium | Not run |
| UI-001 | Responsive menu | Render menu at mobile and desktop widths | No horizontal overflow; content usable | High | Passed (browser) |
| UI-002 | Responsive administration | Render dashboard, foods, categories, QR, and settings at mobile and desktop widths | Navigation and forms remain usable without page overflow | High | Passed (browser, after CSS fix) |
| UI-003 | Frontend routing | Navigate public and admin routes in browser; open protected route after logout | Correct page and guard render | High | Passed (browser) |
| UI-004 | Mobile route-shell smoke check | Open `/menu` and admin pages at 390 × 844 | Pages render without horizontal overflow | Medium | Passed (browser, live test database) |

## Executed Validation Summary

- `backend`: `npm test` — **18 passed, 0 failed** using an ephemeral MongoDB test server. Includes analytics assertions for category distribution and the current month's food count.
- `frontend`: `npm run lint` — **passed**.
- `frontend`: `npm run build` — **passed**, 702 modules transformed; dashboard is a lazy-loaded 442.72 kB chunk (124.77 kB gzip).
- Backend source syntax check — **passed**. Third-party `node_modules` files are excluded from the final source-only check.
- Local MongoDB/API smoke — **passed**: local MongoDB ping succeeded; backend connected on port 5001; `/api/health` returned HTTP 200 with database connected.
- Initial-admin setup — **passed** on `dineflow_phase16_verification`; bcrypt hash verified, plaintext absent, repeated setup detected the existing account.
- Browser functional checks — **passed** for login/logout/re-login, invalid login, protected route, category and food creation, local image preview/upload, public menu/search/category filtering, settings save, QR generation/preview, and analytics data/chart rendering.
- Responsive browser checks — **passed** at 390 × 844 and 1280 × 900 on public menu and admin pages after correcting mobile navigation/chart overflow.
- Previous no-database smoke checks remain **passed**: CSRF returned 200; health and database-dependent endpoints returned 503 when DB configuration was unavailable.
- A first backend test invocation from the workspace root failed because no root `package.json` exists; rerunning from `backend/` produced the final **18/18 pass**. During verification, analytics aggregation and post-logout CSRF regressions were found and fixed; final checks passed.
- `npm audit` and `npm audit --omit=dev` — **0 vulnerabilities** in both final audit runs.

### Phase 16 status summary

- **Passed:** Local MongoDB connection, health API, initial-admin setup/idempotence, backend tests, frontend lint, core browser workflows, analytics aggregation/chart, QR preview, local image upload, and responsive checks.
- **Failed:** None in the final verification run. The initial test invocation from the wrong directory and a first regression assertion expectation were corrected; the discovered analytics and logout/CSRF defects were fixed and retested.
- **Blocked:** Atlas and Cloudinary checks; no Atlas URI or Cloudinary account/credentials were supplied.
- **Not Executed:** QR download/print/copy controls, physical-phone QR scan, browser logo lifecycle, deployment, and production HTTPS/session verification.

The persistent verification database and its test fixtures remain in place; no production data was modified.
