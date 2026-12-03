# Online ordering deployment readiness

Online ordering remains unavailable until its encryption key is configured and the required indexes have been reviewed and installed. Restaurant records with a missing `acceptingOrders` field are treated as disabled.

## Server secrets and settings

Configure these in the Render service environment, never in the frontend build:

- `TRACKING_TOKEN_ENCRYPTION_ACTIVE_VERSION` (for example `V1`)
- `TRACKING_TOKEN_ENCRYPTION_KEY_V1` (base64 encoding of exactly 32 cryptographically random bytes)
- `ORDER_CREATE_RATE_MAX`, `ORDER_CREATE_RATE_WINDOW_MS`
- `PIN_LOOKUP_RATE_MAX`, `PIN_LOOKUP_RATE_WINDOW_MS`
- `ORDER_TRACK_RATE_MAX`, `ORDER_TRACK_RATE_WINDOW_MS`

For rotation, provision the next `TRACKING_TOKEN_ENCRYPTION_KEY_Vn`, retain older keys while records use them, and switch the active version only after the new key is available. Never log key or token material.

Generate a key locally with Node.js, then enter its output directly into the Render secret field without saving it in the repository:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

## Index rollout

Before production index creation, take a read-only inventory of existing indexes and check existing records for conflicts. The Order schema deliberately has `autoIndex: false`; the PIN schema also has automatic index creation disabled. Do not let application startup create these production indexes implicitly.

Required additions to review:

- `orders`: unique partial `trackingTokenHash`; unique partial `{ restaurantId: 1, "idempotency.key": 1 }`; `{ restaurantId: 1, createdAt: -1 }`; `{ restaurantId: 1, status: 1, createdAt: -1 }`.
- `serviceablepins`: unique `{ pinCode: 1 }`; `{ isEnabled: 1, pinCode: 1 }`.

No TTL index is used for orders or idempotency. Expired idempotency keys stay reserved on their order. Legacy `PENDING` documents are not migrated or rewritten. The application checks required order indexes and fails closed for order creation if they are missing.

## Transaction and security checks

- Verify the live Atlas connection reports a replica set and successfully supports transactions using a controlled non-production readiness check. Do not use real customer orders for this check.
- Run `cd backend && npm run test:transactions` and `cd backend && node --test tests/ordering.integration.test.js` in CI or a developer environment. Both use local in-memory replica sets.
- Confirm Render/proxy access logs redact tracking credentials; the browser tracking URL places the token in a fragment and the API sends it in a request body.
- Confirm `/track` responses set `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, and the tracking-page CSP. The tracking page must not load analytics or third-party scripts.
- Keep accepting-orders off until the key, indexes, transaction readiness, logs, and admin configuration have been reviewed.

## Staged deployment

1. Review current production indexes and legacy order documents read-only.
2. Configure encryption keys in Render secrets and validate the active key without printing it.
3. Review and manually apply the approved additive indexes; do not alter legacy orders.
4. Deploy backend and frontend together, with ordering disabled.
5. Verify public menu, CSRF/origin checks, transaction readiness, PIN operations, and token log redaction.
6. Add serviceable areas and food classifications through the admin UI.
7. Enable online ordering only after operational sign-off.
