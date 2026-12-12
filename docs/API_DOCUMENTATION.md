# ShopEasy REST API Documentation

Base URL (local development): `http://localhost:5000/api`

All protected routes require an `Authorization: Bearer <jwt_token>` header.

---

## Order Status Policy & Compatibility

ShopEasy supports both the original internship specification (`Placed → Shipped → Delivered`) and the extended fulfillment workflow (`Pending → Processing → Shipped → Delivered`):

| Current Status | Allowed Next Transitions | Customer Cancel Allowed? | Stock Restored on Cancel? |
|---|---|---|---|
| `Pending` | `Processing`, `Shipped`, `Cancelled` | Yes | Yes (transactional) |
| `Placed` | `Processing`, `Shipped`, `Cancelled` | Yes | Yes (transactional) |
| `Processing` | `Shipped`, `Cancelled` | No | Yes (admin cancel) |
| `Shipped` | `Delivered` | No | N/A |
| `Delivered` | *(Terminal)* | No | N/A |
| `Cancelled` | *(Terminal)* | No | N/A |

---

## 1. Health & Authentication (`/api/health`, `/api/auth`)

### `GET /api/health`
- **Auth:** Public
- **200 OK:** `{ "success": true, "message": "ShopEasy server is running!" }`

### `POST /api/auth/register`
- **Auth:** Public (Rate-limited: 5 requests/hour)
- **Request:** `{ "name": "Alice", "email": "alice@example.com", "password": "<min 6 chars>" }`
- **201 Created:** `{ "success": true, "message": "Registration successful!", "token": "...", "user": { "id": 1, "name": "Alice", "email": "alice@example.com", "role": "customer", "account_status": "active" } }`
- **Errors:** `400` validation error, `409` email already exists, `429` rate limit exceeded.

### `POST /api/auth/register-seller`
- **Auth:** Public (Rate-limited: 5 requests/hour)
- **Request:** `{ "name": "Seller Name", "store_name": "TechHub", "email": "seller@example.com", "password": "<min 8 chars>" }`
- **201 Created:** Creates user with `role: "seller"`, `account_status: "pending"`. Requires Super Admin approval before using `/api/seller/*`.

### `POST /api/auth/login`
- **Auth:** Public (Rate-limited: 10 attempts/15 min)
- **Request:** `{ "email": "alice@example.com", "password": "<password>" }`
- **200 OK:** `{ "success": true, "message": "Login successful!", "token": "...", "user": { "id": 1, "name": "Alice", "email": "alice@example.com", "role": "customer", "account_status": "active", "store_name": null } }`
- **Errors:** `400` missing fields, `401` invalid credentials, `403` suspended or rejected account.

---

## 2. Profile (`/api/auth/profile`, `/api/auth/me`)

### `GET /api/auth/profile` (Alias: `GET /api/auth/me`)
- **Auth:** Bearer Token (any active/pending logged-in role)
- **200 OK:** `{ "success": true, "message": "Profile loaded successfully.", "user": { "id": 1, "name": "Alice", "email": "alice@example.com", "role": "customer", "address": "", "created_at": "2026-12-11 04:00:00" } }`
- **Errors:** `401` invalid/missing token, `404` user not found.

### `PUT /api/auth/profile`
- **Auth:** Bearer Token
- **Request:** `{ "name": "Alice Updated", "address": "42 MG Road, Bengaluru" }`
- **200 OK:** Updates name and saved address.

---

## 3. Products (`/api/products`)

### `GET /api/products`
- **Auth:** Public
- **Query Params:** `search`, `category` (category ID), `minPrice`, `maxPrice`, `sort` (`newest` | `price_asc` | `price_desc` | `name_asc`), `page` (default `1`), `limit` (default `8`, max `100`).
- **200 OK:**
  ```json
  {
    "success": true,
    "count": 8,
    "totalProducts": 15,
    "currentPage": 1,
    "pageSize": 8,
    "totalPages": 2,
    "products": []
  }
  ```
- **Errors:** `400` invalid filter, page, or limit.

### `GET /api/products/:id`
- **Auth:** Public
- **200 OK:** `{ "success": true, "product": { ... } }`
- **Errors:** `400` invalid ID, `404` product not found.

---

## 4. Categories (`/api/categories`)

### `GET /api/categories`
- **Auth:** Public
- **200 OK:** `{ "success": true, "count": 5, "categories": [{ "id": 1, "name": "Electronics", "description": "...", "product_count": 3, "total_stock": 63 }] }`

### `GET /api/categories/:id`
- **Auth:** Public
- **200 OK / 400 / 404**

---

## 5. Cart (`/api/cart`)

All routes require **Bearer Token**.

- `GET /api/cart` → `{ "success": true, "count": 1, "items": [...], "totalAmount": 1499 }`
- `POST /api/cart` → Body: `{ "productId": 1, "quantity": 1 }` → `200 OK` (Errors: `400` invalid ID/quantity or insufficient stock, `404` product not found)
- `PUT /api/cart/:id` → Body: `{ "quantity": 2 }` → `200 OK` (`400`/`404`)
- `DELETE /api/cart/:id` → `200 OK` (`400`/`404`)

---

## 6. Wishlist (`/api/wishlist`)

All routes require **Bearer Token**.

- `GET /api/wishlist` → `{ "success": true, "count": 1, "items": [...] }`
- `POST /api/wishlist` → Body: `{ "productId": 1 }` → `201 Created` (Errors: `400`, `404` product missing, `409` duplicate)
- `DELETE /api/wishlist/:productId` → `200 OK` (`400`/`404`)

---

## 7. Reviews & Ratings (`/api/reviews`)

- `GET /api/reviews/product/:productId` (Public) → `{ "success": true, "averageRating": 4.5, "reviewCount": 2, "reviews": [...] }`
- `GET /api/reviews/eligibility/:productId` (Bearer) → `{ "success": true, "hasPurchasedDelivered": true, "canReview": true, "existingReview": null }`
- `POST /api/reviews` (Bearer) → Body: `{ "productId": 1, "rating": 5, "comment": "Great quality!" }` → `201 Created` (`403` if no `Delivered` purchase, `409` duplicate)
- `PUT /api/reviews/:id` (Bearer, Owner only) → Body: `{ "rating": 4, "comment": "Updated review text." }` → `200 OK` (`403`/`404`)
- `DELETE /api/reviews/:id` (Bearer, Owner or `admin`/`super_admin`) → `200 OK` (`403`/`404`)

---

## 8. Orders (`/api/orders`)

All routes require **Bearer Token**.

- `POST /api/orders` (COD Checkout)
  - **Request:**
    ```json
    {
      "shipping_name": "Aarav Sharma",
      "shipping_phone": "9876543210",
      "shipping_street": "42 MG Road, Indiranagar",
      "shipping_city": "Bengaluru",
      "shipping_state": "Karnataka",
      "shipping_pincode": "560038"
    }
    ```
  - **201 Created:** Creates `Pending` COD order, inserts `order_items`, decrements stock, clears cart atomically.
  - **Errors:** `400` validation error (invalid Indian phone / 6-digit PIN), empty cart, or insufficient stock.
- `GET /api/orders` → Customer's own order history.
- `GET /api/orders/:id` → Order details scoped to `req.user.id` (`404` if not owner).
- `PUT /api/orders/:id/cancel` → Cancels `Pending` or `Placed` order and restores stock transactionally (`400` if Shipped/Delivered/Cancelled, `404` if not found).

---

## 9. Payments (`/api/payments`)

All routes require **Bearer Token**.

- `GET /api/payments/config` → `{ "success": true, "codEnabled": true, "razorpayEnabled": false, "razorpayKeyId": null }`
- `POST /api/payments/razorpay/create-order` → Validates structured shipping fields & cart stock, creates Razorpay order (`503` if test keys unconfigured), saves `payments` record (`status: "created"`).
- `POST /api/payments/razorpay/verify` → Body: `{ "razorpay_order_id": "...", "razorpay_payment_id": "...", "razorpay_signature": "..." }` → Verifies HMAC-SHA256 signature (`400` on invalid signature), creates `Paid` order transactionally, prevents duplicate order creation (`200` idempotent replay / `409` conflict).
- `POST /api/payments/razorpay/status` → Body: `{ "razorpay_order_id": "...", "status": "failed" | "cancelled" }` → Updates pending payment record.

---

## 10. Seller (`/api/seller`)

Requires **Bearer Token** with `role: "seller"` and `account_status: "active"` (`403` if pending/suspended/other role).

- `GET /api/seller/dashboard` → Seller-scoped product, low-stock (`< 5`), order count, and revenue metrics.
- `GET /api/seller/products` → Seller's own products.
- `POST /api/seller/products` → Create product owned by seller (`201`).
- `PUT /api/seller/products/:id` → Update own product (`403` if owned by another seller).
- `DELETE /api/seller/products/:id` → Delete own product (`409` if in cart/order).
- `GET /api/seller/orders` → Orders containing this seller's products (with seller-specific items & subtotal).

---

## 11. Admin (`/api/admin`)

Requires **Bearer Token** with `role: "admin"` or `"super_admin"`.

- `GET /api/admin/dashboard` (Alias: `GET /api/admin/stats`) → Platform summary metrics & recent orders.
- `POST /api/admin/products`, `PUT /api/admin/products/:id`, `DELETE /api/admin/products/:id` (Aliases: `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id`)
- `POST /api/admin/categories`, `PUT /api/admin/categories/:id`, `DELETE /api/admin/categories/:id` (Aliases: `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id`)
- `GET /api/admin/orders`, `GET /api/admin/orders/:id`, `PUT /api/admin/orders/:id/status` (Alias: `PATCH /api/admin/orders/:id/status`)
- `GET /api/admin/reviews`, `DELETE /api/admin/reviews/:id`

---

## 12. Super Admin (`/api/super-admin`)

Requires **Bearer Token** with `role: "super_admin"` (`403` for `customer`, `seller`, and ordinary `admin`).

- `GET /api/super-admin/dashboard` → Platform-wide users, pending sellers, orders, paid online value, reviews, recent activity.
- `GET /api/super-admin/users` (optional `?role=` & `?status=`)
- `PUT /api/super-admin/sellers/:id/status` → `{ "account_status": "active" | "rejected" | "suspended" }`
- `PUT /api/super-admin/users/:id/status` → `{ "account_status": "active" | "suspended" }`
- `PUT /api/super-admin/users/:id/role` → `{ "role": "customer" | "admin" }`
- `GET /api/super-admin/products` → All products with seller/store attribution.
- `GET /api/super-admin/orders`, `GET /api/super-admin/orders/:id`, `PUT /api/super-admin/orders/:id/status`
- `POST /api/super-admin/categories`, `PUT /api/super-admin/categories/:id`, `DELETE /api/super-admin/categories/:id`
- `GET /api/super-admin/reviews`, `DELETE /api/super-admin/reviews/:id`
