# GiftSolutionOnline — Unified REST API Documentation (`/api/v1`)

All endpoints return a standardized JSON envelope:
- Success: `{ "success": true, "data": ..., "meta": { "page", "limit", "total", "totalPages" } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... } }`

## Required Headers
- `Authorization: Bearer <accessToken>` (15-min JWT)
- `X-Branch-Id: <branch-uuid | ALL>` (Global Owner/Super Admin can query `ALL` or scope to any branch; branch staff are strictly constrained to assigned branches)
- `X-Request-Id` (optional correlation ID echoed in responses)

## Route Groups

| Module | Base Path | Key Operations |
| :--- | :--- | :--- |
| **Health** | `/api/v1/healthz`, `/api/v1/readyz` | Liveness and PostgreSQL readiness checks |
| **Auth** | `/api/v1/auth` | `POST /register`, `POST /login` (portal-scoped), `POST /refresh` (HttpOnly cookie rotation + reuse detection), `POST /logout`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`, `GET /me`, `POST /sessions/:id/revoke` |
| **Users & Staff** | `/api/v1/users` | Staff CRUD, role & branch assignment, `POST /:id/revoke-sessions`, `GET /:id/login-history` |
| **Audit** | `/api/v1/audit-logs` | Immutable security & operational diff logs |
| **Branches** | `/api/v1/branches` | Multi-branch, warehouse, and POS cash register management |
| **Catalog** | `/api/v1/catalog` | Categories, brands, GST slabs, products/variants, `GET /barcodes/lookup/:code`, `POST /bulk-price-update`, `POST /import`, `GET /export`, `POST /labels/pdf`, `POST /media/sign` |
| **Inventory** | `/api/v1/inventory` | `GET /balances`, `GET /ledger`, `GET /valuation`, `POST /opening-stock`, `POST /adjustments`, `POST /transfers`, `POST /transfers/:id/dispatch`, `POST /transfers/:id/receive` |
| **Purchases** | `/api/v1/purchases` | Suppliers, POs, GRNs with freight/landed cost allocation, purchase returns, supplier payments, performance reports |
| **POS** | `/api/v1/pos` | `GET /sync/catalog`, `POST /sync/batch`, `POST /checkout` (split payments), `GET /sales`, `POST /returns`, cash session open/movement/blind-close |
| **Storefront** | `/api/v1/storefront` | `GET /products/:slug`, `GET /track/:orderNumber`, `POST /cart/items`, `POST /checkout`, customer wishlist, addresses, orders, and birthday/anniversary reminders |
| **Orders** | `/api/v1/orders` | `GET /`, `POST /:id/status` (8-stage workflow), `POST /shipments`, `POST /:id/refund`, `GET /:id/invoice.pdf`, `GET /:id/shipping-label.pdf` |
| **Payments** | `/api/v1/payments` | `POST /initiate`, `POST /webhooks/razorpay`, `POST /webhooks/cashfree`, `POST /webhooks/shiprocket` (HMAC verified + idempotent) |
| **Finance** | `/api/v1/finance` | Expense categories, expenses, `GET /ledger`, `GET /pnl`, `GET /gst-report`, `POST /daily-closing` |
| **Analytics** | `/api/v1/analytics` | `GET /owner-dashboard` (date presets + custom range, consolidated & branch-wise KPIs) |
| **Notifications** | `/api/v1/notifications` | `GET /logs`, `POST /orders/:id/notify`, `POST /reminders/run` |
