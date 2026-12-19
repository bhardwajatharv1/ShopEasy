# ShopEasy REST API Documentation

This document describes the routes currently registered by `server/app.js` and `server/routes/*.js`.

- **Local base URL:** `http://localhost:5000`
- **API prefix:** `/api`
- **Content type:** `application/json` for JSON request bodies unless an endpoint uses `multipart/form-data`.
- **Authentication:** Protected endpoints require `Authorization: Bearer <jwt_token>`.
- **Roles:** `customer` and `admin`. Guest users can browse public catalog endpoints without an account. There is no seller or super-admin API in the current three-role application.

## Authentication and access rules

| Access | Meaning |
|---|---|
| Public | No token required |
| Bearer | Any authenticated account accepted by `protect` |
| Admin | Authenticated account with `role: "admin"` |

Registration creates a `customer` account. Admin accounts are provisioned separately with `node server/create-admin.js`; do not register an admin through the public registration endpoint. JWT tokens expire after one day. The login endpoint is limited to 10 attempts per 15 minutes and registration to 5 attempts per hour (per configured rate-limit behavior). Suspended or rejected accounts are denied by authentication middleware.

There is no server-side logout route: the client logs out by clearing its stored token. `GET /api/auth/me` and `GET /api/auth/profile` are aliases.

## 1. Health and authentication

### `GET /api/health`
- **Access:** Public
- **Success:** `200`
- **Response:**
  ```json
  { "success": true, "message": "ShopEasy server is running!" }
  ```

### `POST /api/auth/register`
- **Access:** Public
- **Request:**
  ```json
  { "name": "Alice Example", "email": "alice@example.com", "password": "example-password" }
  ```
- `name`: string, 2–80 characters; `email`: valid email; `password`: string of at least 6 characters.
- **Success:** `201`; creates a customer, creates the customer's cart, and returns `{ success, message, token, user }`.
- **Errors:** `400` invalid/missing fields; `409` email already registered; `429` rate limit.

### `POST /api/auth/login`
- **Access:** Public
- **Request:** `{ "email": "alice@example.com", "password": "example-password" }`
- **Success:** `200`; returns `{ success, message, token, user }` (the password hash is not returned).
- **Errors:** `400` missing/invalid fields; `401` invalid credentials; `403` suspended/rejected account; `429` rate limit.

## 2. User profile

### `GET /api/auth/profile` and `GET /api/auth/me`
- **Access:** Bearer
- **Success:** `200`; returns `{ success, message, user }` with profile fields including `id`, `name`, `email`, `role`, `address` and `created_at` (where available).
- **Errors:** `401` missing/invalid/expired token; `403` suspended/rejected account; `404` account not found.

### `PUT /api/auth/profile`
- **Access:** Bearer
- **Request:**
  ```json
  { "name": "Alice Updated", "address": "42 MG Road, Bengaluru" }
  ```
- `name` is required and must be 2–80 characters. `address` is optional and may contain up to 300 characters.
- **Success:** `200`; returns the updated user profile.
- **Errors:** `400` validation error; `401` unauthenticated; `403` blocked account; `500` update failure.

## 3. Products

### `GET /api/products`
- **Access:** Public
- **Query parameters:**
  - `search`: matches product name or description.
  - `category`: positive category ID.
  - `minPrice`, `maxPrice`: non-negative numeric bounds.
  - `sort`: `newest` (default), `price_asc`, `price_desc`, or `name_asc`.
  - `page`: positive integer, default `1`.
  - `limit`: integer from `1` to `100`, default `8`.
- **Success:** `200`; returns `success`, `count`, `totalProducts`, `currentPage`, `pageSize`, `totalPages`, and `products`. Product records include gallery fields and `images` when supported by the migrated schema.
- **Errors:** `400` invalid category, price, page, or limit.

### `GET /api/products/top-selling`
- **Access:** Public
- **Success:** `200`; returns `{ "success": true, "products": [...] }` (up to 24 admin-curated products; empty array if the top-selling migration is not present).

### `GET /api/products/:id`
- **Access:** Public
- **Success:** `200`; returns `{ "success": true, "product": {...} }`.
- **Errors:** `400` invalid ID; `404` product not found.

### Admin product CRUD aliases
The following routes are also available under `/api/admin/products` (see section 10).

- `POST /api/products` — **Admin**; creates a product (`201`).
- `PUT /api/products/:id` — **Admin**; updates a product (`200`).
- `DELETE /api/products/:id` — **Admin**; deletes a product (`200`).

Create/update JSON body requires:
```json
{
  "category_id": 1,
  "name": "USB-C Hub",
  "description": "7-in-1 aluminum USB-C hub.",
  "price": 1599,
  "stock": 20,
  "image": "/images/usb-c-hub.png",
  "image_2": null,
  "image_3": null,
  "image_4": null,
  "video_url": null,
  "is_top_selling": false,
  "top_selling_order": null
}
```
`category_id` must refer to an existing category; `name` is required (max 200 chars), `description` is required (max 2000 chars), `price` must be a non-negative JSON number, and `stock` a non-negative integer. Images may be supplied as `image`/`image_2`/`image_3`/`image_4` or as an `images` array (maximum four). Image values may be supported HTTP(S) URLs, `/images/...`, `/uploads/...` paths, or supported base64 image data. `video_url` is optional and must be an MP4 upload path or HTTP(S) URL. Top-selling flags are optional.

Delete returns `409` if the product is referenced by an existing cart or order; otherwise `200`. Invalid fields/category return `400`; missing product returns `404`.

## 4. Categories

### `GET /api/categories`
- **Access:** Public
- **Success:** `200`; returns `{ success, count, categories }`. Category entries include product count and total stock; image is included when available.

### `GET /api/categories/:id`
- **Access:** Public
- **Success:** `200`; returns `{ success, category }`.
- **Errors:** `400` invalid ID; `404` category not found.

### Admin category CRUD aliases
The same create/update/delete operations are available under `/api/admin/categories` (see section 10).

- `POST /api/categories` — **Admin**; body `{ "name": "Electronics", "description": "Devices and accessories", "image": "/uploads/categories/example.png" }`; name and description are required strings; image is optional. Success `201`.
- `PUT /api/categories/:id` — **Admin**; same required fields; success `200`.
- `DELETE /api/categories/:id` — **Admin**; success `200`; returns `409` if the category still contains products.
- Duplicate category name returns `409`; invalid fields/ID return `400`; missing category returns `404`.

## 5. Shopping cart

All cart routes require **Bearer** authentication and operate only on the current user's cart.

| Method and route | Request | Success |
|---|---|---|
| `GET /api/cart` | None | `200`; `{ success, count, items, totalAmount }` |
| `POST /api/cart` | `{ "productId": 1, "quantity": 1 }` (`quantity` defaults to 1) | `200`; adds/increments item |
| `PUT /api/cart/:id` | `{ "quantity": 2 }` | `200`; updates cart-item quantity |
| `DELETE /api/cart/:id` | None | `200`; removes cart item |

Invalid IDs/quantities or insufficient stock return `400`; missing product/cart item returns `404`; missing/invalid token returns `401`.

## 6. Wishlist

All wishlist routes require **Bearer** authentication and are scoped to the current user.

- `GET /api/wishlist` — returns `{ success, count, items }` (`200`).
- `POST /api/wishlist` — body `{ "productId": 1 }`; adds an item (`201`).
- `DELETE /api/wishlist/:productId` — removes an item (`200`).

Errors: `400` invalid product ID; `404` product/item not found; `409` duplicate wishlist entry; `401` unauthenticated.

## 7. Reviews and ratings

### `GET /api/reviews/product/:productId`
- **Access:** Public
- **Success:** `200`; returns `{ success, averageRating, reviewCount, reviews }`.

### `GET /api/reviews/eligibility/:productId`
- **Access:** Bearer
- **Success:** `200`; returns `hasPurchasedDelivered`, `canReview`, and `existingReview`. A customer can review only after a delivered purchase and only once per product.

### `POST /api/reviews`
- **Access:** Bearer
- **Request:** `{ "productId": 1, "rating": 5, "comment": "Great quality and value!" }`
- `rating` must be an integer from 1 to 5; `comment` must be 5–1000 characters.
- **Success:** `201`.
- **Errors:** `400` invalid input; `403` no delivered purchase; `404` product not found; `409` review already exists.

### `PUT /api/reviews/:id`
- **Access:** Bearer; owner only
- **Request:** `{ "rating": 4, "comment": "Updated review text." }`
- **Success:** `200`.
- **Errors:** `400` invalid input; `403` not the review owner; `404` review not found.

### `DELETE /api/reviews/:id`
- **Access:** Bearer; review owner or admin
- **Success:** `200`.
- **Errors:** `400` invalid ID; `403` not permitted; `404` review not found.

## 8. Orders

All customer order routes require **Bearer** authentication. Customers can access only their own orders.

### `POST /api/orders` — Cash on Delivery checkout
Request body:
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
Shipping fields are validated by the shipping validator (including Indian phone and PIN formats). The server calculates the total from the cart; clients do not submit an order total. On success (`201`), the server creates a `Pending` COD order, writes order items, reduces stock, and clears the cart in a database transaction.

Errors: `400` invalid shipping details, empty cart, or insufficient stock; `401` unauthenticated.

### Other customer order routes
- `GET /api/orders` — customer's order history (`200`).
- `GET /api/orders/:id` — order details and items (`200`); `400` invalid ID; `404` not found or not owned by the user.
- `PUT /api/orders/:id/cancel` — customer cancellation (`200`) only while status is `Pending` or legacy `Placed`; stock is restored transactionally. Returns `400` when the status cannot be cancelled and `404` when the order is not found.

## 9. Payments

All payment routes require **Bearer** authentication. Cash on Delivery is enabled. Razorpay endpoints require valid test/live credentials in the server environment; do not put secrets in Postman or source control.

- `GET /api/payments/config` — returns `{ success, codEnabled, razorpayEnabled, razorpayKeyId }` (`200`).
- `POST /api/payments/razorpay/create-order` — request uses the same structured shipping fields as COD checkout. Validates cart and shipping, creates a provider order and payment record. Success `201`; `400` invalid shipping/empty cart/stock issue; `503` Razorpay is not configured.
- `POST /api/payments/razorpay/verify` — request:
  ```json
  { "razorpay_order_id": "provider_order_id", "razorpay_payment_id": "provider_payment_id", "razorpay_signature": "provider_signature" }
  ```
  Verifies the provider signature and finalizes the order transactionally. Success `201`; an identical already-processed payment may return `200`; invalid details/signature `400`; payment record not found `404`; conflicting replay `409`.
- `POST /api/payments/razorpay/status` — request `{ "razorpay_order_id": "provider_order_id", "status": "failed" }` (status may be `failed` or `cancelled`). Updates a pending payment record; success `200`; invalid request `400`; pending record not found `404`.

## 10. Admin

Every `/api/admin/*` route requires **Admin** access (`protect` plus `adminOnly`). `admin` is the only privileged role accepted by the current middleware; `super_admin` is not a supported application role.

### Dashboard
- `GET /api/admin/dashboard` — platform summary and recent orders (`200`).
- `GET /api/admin/stats` — alias of dashboard statistics (`200`).

### Product management
- `POST /api/admin/products` — create product; same body and validation as `POST /api/products`; success `201`.
- `PUT /api/admin/products/:id` — update product; same body and validation; success `200`.
- `DELETE /api/admin/products/:id` — delete product; success `200`; `409` if referenced by cart/order.

### Category management
- `POST /api/admin/categories` — create category; same body and validation as `POST /api/categories`; success `201`.
- `PUT /api/admin/categories/:id` — update category; success `200`.
- `DELETE /api/admin/categories/:id` — delete category; success `200`; `409` if products still belong to it.

### Order management
- `GET /api/admin/orders` — list all orders (`200`).
- `GET /api/admin/orders/:id` — any order details, including customer name/email (`200`); `404` if not found.
- `PUT /api/admin/orders/:id/status` and `PATCH /api/admin/orders/:id/status` — request `{ "status": "Shipped" }`; allowed target values are `Processing`, `Shipped`, `Delivered`, `Cancelled`. Valid transitions are shown below. Success `200`; `400` invalid transition/status; `404` order not found.

| Current status | Allowed next status |
|---|---|
| `Pending` or legacy `Placed` | `Processing`, `Shipped`, `Cancelled` |
| `Processing` | `Shipped`, `Cancelled` |
| `Shipped` | `Delivered` |
| `Delivered` | None (terminal) |
| `Cancelled` | None (terminal) |

Admin cancellation restores stock. Delivering a COD order marks its payment status as paid.

### Review moderation
- `GET /api/admin/reviews` — list all reviews (`200`).
- `DELETE /api/admin/reviews/:id` — admin moderation delete (`200`); `400` invalid ID; `404` not found.

### Media upload endpoints
All require **Admin** access and use `multipart/form-data`.

| Method and route | Form field | File constraints | Success |
|---|---|---|---|
| `POST /api/admin/uploads/products` | `images` | 1–4 JPG/JPEG/PNG/WebP files, max 5 MB each | `201`; returns `images` URL array |
| `POST /api/admin/uploads/products/video` | `video` | One MP4 file; default max 30 MB, configurable with `PRODUCT_VIDEO_MAX_SIZE_MB` | `201`; returns `video` URL |
| `POST /api/admin/uploads/categories` | `image` | One JPG/JPEG/PNG/WebP file, max 5 MB | `201`; returns `image` URL |

Upload validation errors return `400`; oversized files return `413`.

## 11. Route inventory and implementation notes

| Method | Endpoint | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/profile`, `/api/auth/me` | Bearer |
| PUT | `/api/auth/profile` | Bearer |
| GET | `/api/products`, `/api/products/top-selling`, `/api/products/:id` | Public |
| POST/PUT/DELETE | `/api/products` and `/api/products/:id` | Admin |
| GET | `/api/categories`, `/api/categories/:id` | Public |
| POST/PUT/DELETE | `/api/categories` and `/api/categories/:id` | Admin |
| GET/POST/PUT/DELETE | `/api/cart` and `/api/cart/:id` | Bearer |
| GET/POST/DELETE | `/api/wishlist` and `/api/wishlist/:productId` | Bearer |
| POST/GET | `/api/orders` | Bearer |
| GET | `/api/orders/:id` | Bearer |
| PUT | `/api/orders/:id/cancel` | Bearer |
| GET/POST | `/api/payments/config`, `/api/payments/razorpay/*` | Bearer |
| GET | `/api/reviews/product/:productId` | Public |
| GET/POST/PUT/DELETE | `/api/reviews/*` (except public product listing) | Bearer; owner/admin rules apply |
| GET/POST/PUT/PATCH/DELETE | `/api/admin/*` | Admin |

The collection and documentation intentionally do not list seller registration, seller portal, super-admin portal, or a server-side logout endpoint because those routes are not registered in the current application.
