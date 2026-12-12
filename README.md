# ShopEasy

A full-stack ecommerce application built with Node.js, Express 5, SQLite (`better-sqlite3`), JWT authentication, `bcryptjs`, and vanilla HTML/CSS/JavaScript.

## Features

- **Customer Storefront:** Registration, login/logout, profile page, product search, category & price filtering, sorting, product detail pages (with scroll-driven headphone assembly animation), shopping cart, wishlist, verified-buyer product reviews & ratings, Cash on Delivery (COD) checkout, Razorpay test-mode online checkout, order history, order details, and Pending-order cancellation with stock restoration.
- **Seller Portal:** Seller registration (`/seller/register.html`), Super Admin approval workflow, seller-scoped dashboard statistics, own-product CRUD, and seller-specific order view (`/seller/index.html`).
- **Admin Panel:** Dashboard statistics and inventory alerts, product CRUD, category CRUD with stock aggregation, order status lifecycle management (`Pending → Processing → Shipped → Delivered / Cancelled`), and review moderation (`/admin/index.html`).
- **Super Admin Control Center:** Platform-wide statistics, customer/seller/admin account management, seller approval/rejection/suspension/reactivation, category management, platform-wide orders/products overview, and review moderation (`/super-admin/index.html`).

## Project Architecture

```text
ShopEasy/
├── .env.example
├── package.json
├── public/
│   ├── admin/             # Admin dashboard, products, categories, orders, reviews
│   ├── seller/            # Seller registration & dashboard
│   ├── super-admin/       # Super Admin control center
│   ├── css/style.css      # Shared ShopEasy design system
│   ├── images/            # Static image assets
│   ├── js/                # Customer frontend scripts
│   └── *.html             # Customer HTML pages
├── server/
│   ├── app.js             # Express app, security headers, CORS, routes
│   ├── db.js              # SQLite connection (supports DB_PATH override)
│   ├── schema.sql         # Full SQLite schema
│   ├── seed.sql           # Initial sample categories & products
│   ├── migrations/        # Additive, backup-first SQLite migrations
│   ├── middleware/        # JWT protect, adminOnly, sellerOnly, superAdminOnly
│   ├── controllers/       # Route business logic
│   ├── routes/            # Express routers
│   └── services/          # Payment provider abstraction (Razorpay)
└── tests/
    └── api.test.js        # Isolated node:test integration suite
```

## Setup & Startup

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Copy `.env.example` to `.env` and configure a strong random `JWT_SECRET` (at least 32 characters):
   ```powershell
   Copy-Item .env.example .env
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
3. If upgrading an existing `server/shopeasy.db`, run the additive migrations in order (each creates an automatic timestamped backup first):
   ```powershell
   node server/migrations/001_major_features.js
   node server/migrations/002_structured_shipping.js
   node server/migrations/003_user_profile_address.js
   ```
   *(Do **not** run `server/setup-db.js` or `server/seed-db.js` against an existing populated database.)*
4. Start the server:
   ```powershell
   npm run dev
   ```
   Open `http://localhost:5000`.

## Environment Variables (Placeholders)

- `JWT_SECRET` (required, >= 32 chars, must not use placeholder values)
- `PORT` (optional, default `5000`)
- `CORS_ORIGIN` (optional, comma-separated allowed origins)
- `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` (optional, Razorpay **Test Mode** API keys from Razorpay Dashboard)
- `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_NAME` (optional defaults for `create-super-admin.js`)

## Roles & Super Admin Bootstrap

- **Roles:** `customer`, `seller`, `admin`, `super_admin`.
- **Admin CLI:** `node server/create-admin.js` (masks password input).
- **Super Admin Bootstrap:** Never hardcoded or auto-promoted. Run explicitly:
  ```powershell
  node server/create-super-admin.js
  ```

## Payment Gateway (Razorpay Test Mode)

- COD is always enabled.
- Online payment uses `server/services/paymentProvider.js` with `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
- Orders are only marked `Paid` and created in `orders` after server-side HMAC-SHA256 signature verification (`POST /api/payments/razorpay/verify`).
- If Razorpay test credentials are not configured, `/api/payments/config` reports `razorpayEnabled: false` and checkout keeps COD active.

## Documentation & Artifacts

- **API Reference:** [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md)
- **Postman Collection:** [`docs/ShopEasy.postman_collection.json`](docs/ShopEasy.postman_collection.json)
- **Database ER Diagram:** [`docs/ER_DIAGRAM.md`](docs/ER_DIAGRAM.md)

## API Overview

- `/api/auth`: `POST /register`, `POST /register-seller`, `POST /login`, `GET /profile`
- `/api/products`: `GET /` (`search`, `category`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`), `GET /:id`
- `/api/categories`: `GET /`, `GET /:id`
- `/api/cart`: `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`
- `/api/wishlist`: `GET /`, `POST /`, `DELETE /:productId`
- `/api/reviews`: `GET /product/:productId`, `GET /eligibility/:productId`, `POST /`, `PUT /:id`, `DELETE /:id`
- `/api/orders`: `POST /`, `GET /`, `GET /:id`, `PUT /:id/cancel`
- `/api/payments`: `GET /config`, `POST /razorpay/create-order`, `POST /razorpay/verify`, `POST /razorpay/status`
- `/api/seller`: `GET /dashboard`, `GET/POST /products`, `PUT/DELETE /products/:id`, `GET /orders`
- `/api/admin`: `GET /dashboard`, product/category/order management, `GET /reviews`, `DELETE /reviews/:id`
- `/api/super-admin`: `GET /dashboard`, `GET /users`, `PUT /sellers/:id/status`, `PUT /users/:id/status`, `PUT /users/:id/role`, `GET /products`, `GET/PUT /orders`, category management, review moderation

## Screenshots

Captured from the live local application (`docs/screenshots/`):

- `homepage.png` — Storefront hero, categories, search/filters, and paginated product grid
- `product-detail.png` — Product detail view with headphone assembly animation & reviews
- `cart.png` — Shopping cart with quantity controls and totals
- `checkout.png` — Structured shipping checkout and COD / Razorpay selector
- `orders.png` — Customer order history
- `admin-dashboard.png` — Admin dashboard statistics
- `admin-products.png` — Admin product management with low-stock highlighting
- `admin-orders.png` — Admin order management

## Testing

Run the isolated automated test suite (uses a temporary SQLite database; never modifies `server/shopeasy.db`):

```powershell
npm test
```

## Known Limitations & Deployment Notes

- JWTs are currently stored in `localStorage` on the frontend; before public production deployment, consider migrating to `HttpOnly; Secure; SameSite` cookies with CSRF protection and a strict CSP.
- Live Razorpay transactions require configuring real Razorpay Test/Live keys and HTTPS in production.
