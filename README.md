# ShopEasy – E-Commerce Application

ShopEasy is a full-stack e-commerce web application developed using Node.js, Express 5, SQLite, JWT authentication, and vanilla HTML, CSS, and JavaScript.

It provides a customer shopping experience and an administrative interface for managing products, categories, orders, and reviews.

## Features

### Customer Storefront
- Customer registration, login, and logout.
- Product browsing, search, filtering, sorting, and pagination.
- Individual product detail pages.
- Product image galleries and demonstration videos.
- Scroll-driven product presentation animation.
- Shopping cart with quantity management.
- Wishlist management.
- Product ratings and verified-buyer reviews.
- Cash on Delivery (COD) checkout.
- Optional Razorpay test-mode online payments.
- Customer profile and order history.
- Order details and eligible order cancellation.

### Admin Panel
- Admin dashboard with statistics and inventory information.
- Product creation, editing, and deletion.
- Category management.
- Product and category image uploads.
- Product demonstration video uploads.
- Customer order management and status updates.
- Review moderation.

### Authentication and Security
- JWT-based authentication.
- Password hashing using bcryptjs.
- Role-based access control.
- Separate customer and admin permissions.
- Login and registration rate limiting.
- Protected administrative API endpoints.
- SQLite foreign-key enforcement.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | HTML5, CSS3, JavaScript |
| Backend | Node.js, Express 5 |
| Database | SQLite, better-sqlite3 |
| Authentication | JWT |
| Password Security | bcryptjs |
| Payments | Razorpay (optional test mode) |
| Testing | Node.js built-in test runner |
| API Testing | Postman |

## Project Architecture

```text
ShopEasy/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
│
├── public/
│   ├── admin/
│   ├── css/
│   ├── images/
│   ├── js/
│   ├── uploads/
│   └── *.html
│
├── server/
│   ├── app.js
│   ├── db.js
│   ├── schema.sql
│   ├── seed.sql
│   ├── setup-db.js
│   ├── seed-db.js
│   ├── create-admin.js
│   ├── middleware/
│   ├── controllers/
│   ├── routes/
│   ├── services/
│   └── migrations/
│
├── tests/
│   └── api.test.js
│
└── docs/
    ├── API_DOCUMENTATION.md
    ├── ShopEasy.postman_collection.json
    ├── ER_DIAGRAM.md
    └── screenshots/
        ├── README.md
        ├── Home Page/
        ├── Login And Register page/
        ├── Products/
        ├── Cart,Wishlist&Order page/
        ├── Profile and Admin/
        └── ER_Diagram/
```

## Requirements

Install the following before running the application:

- Node.js (LTS recommended).
- npm (included with Node.js).
- Git (optional, for cloning the repository).

## Installation and Setup

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd ShopEasy
```

Replace the placeholder with your actual GitHub repository URL.

Alternatively, download and extract the project source code.

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy the example environment file:

```powershell
Copy-Item .env.example .env
```

Generate a strong random JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Open `.env` and replace the `JWT_SECRET` placeholder with the generated value.

Default server port:

```env
PORT=5000
```

Optional environment variables:

| Variable | Purpose |
|---|---|
| JWT_SECRET | Required secret used for JWT signing |
| PORT | Server port; defaults to 5000 |
| CORS_ORIGIN | Optional allowed CORS origins |
| RAZORPAY_KEY_ID | Optional Razorpay test key |
| RAZORPAY_KEY_SECRET | Optional Razorpay test secret |

Never commit `.env` or expose secret keys publicly.

### 4. Initialize a fresh database

For a new installation only, create the database tables:

```bash
node server/setup-db.js
```

Insert the sample categories and products:

```bash
node server/seed-db.js
```

**Important:** These commands are intended for a fresh database. Do not run database setup or seed scripts against an existing populated database because doing so may alter existing data or cause duplicate-data errors.

The default SQLite database location is:

```text
server/shopeasy.db
```

The application also supports a custom database path through `DB_PATH`.

### 5. Create an administrator account

Run:

```bash
node server/create-admin.js
```

The script interactively asks for:

- Admin name.
- Admin email.
- Admin password.

The password must contain at least eight characters. It is hashed using bcryptjs before being stored.

No fixed administrator password is included in the repository.

### 6. Start the application

Development mode:

```bash
npm run dev
```

Production-style startup:

```bash
npm start
```

Open the application:

http://localhost:5000

## Database Migrations

The project includes seven migration scripts:

1. `001_major_features.js`
2. `002_structured_shipping.js`
3. `003_user_profile_address.js`
4. `004_product_gallery_and_category_images.js`
5. `005_product_video.js`
6. `006_top_selling_products.js`
7. `007_three_role_architecture.js`

These migrations update existing database structures and support the application's evolving features.

For an existing database, inspect its current schema and migration requirements before running any migration. Follow the intended migration order and preserve a verified backup.

Do not run all migration scripts blindly against an already updated database.

## User Roles

ShopEasy currently supports three access levels:

| Role | Permissions |
|---|---|
| Guest | Browse publicly available products and categories |
| Customer | Manage profile, cart, wishlist, reviews, checkout, and orders |
| Admin | Manage products, categories, orders, dashboard statistics, and reviews |

Administrative API routes require authentication and administrator privileges.

## Payment Integration

ShopEasy supports two checkout methods:

### Cash on Delivery
- Available without payment gateway credentials.
- Orders are created through the COD checkout flow.

### Razorpay
- Optional online payment integration.
- Supports Razorpay test-mode credentials.
- Uses server-side payment signature verification.
- Requires appropriate Razorpay API credentials in `.env`.

Razorpay test mode does not represent live payment processing.

## API Documentation

Detailed API documentation:

[ShopEasy API Documentation](docs/API_DOCUMENTATION.md)

Postman collection:

[ShopEasy Postman Collection](docs/ShopEasy.postman_collection.json)

The collection can be imported into Postman for endpoint testing.

### Main API Modules

| Endpoint | Description |
|---|---|
| `/api/auth` | Registration and login |
| `/api/products` | Product listing and details |
| `/api/categories` | Category information |
| `/api/cart` | Shopping cart |
| `/api/wishlist` | Wishlist |
| `/api/reviews` | Product reviews and ratings |
| `/api/orders` | Order creation and management |
| `/api/payments` | Payment configuration and processing |
| `/api/admin` | Administrative operations |

Refer to the API documentation for individual methods, request bodies, authentication requirements, and responses.

## Database ER Diagram

The database entity-relationship diagram is available in:

[ER Diagram – Markdown](docs/ER_DIAGRAM.md)

[ER Diagram – PNG](docs/screenshots/ER_Diagram/ShopEasy_ER_Diagram.png)

[ER Diagram – PDF](docs/screenshots/ER_Diagram/ShopEasy_ER_Diagram.pdf)

## Application Screenshots

The project includes 26 PNG screenshots and one PDF version of the ER diagram.

### Home Page

- [Homepage 01](docs/screenshots/Home%20Page/Homepage_01.png)
- [Homepage 02](docs/screenshots/Home%20Page/Homepage_02.png)
- [Homepage 03](docs/screenshots/Home%20Page/Homepage_03.png)
- [Minimized Homepage](docs/screenshots/Home%20Page/Homepage_minimized.png)

### Login and Registration

- [Login Page](docs/screenshots/Login%20And%20Register%20page/Login%20Page.png)
- [Register Page](docs/screenshots/Login%20And%20Register%20page/Register%20Page.png)

### Products

- [Latest Products](docs/screenshots/Products/Latest_Products.png)
- [Product Filters](docs/screenshots/Products/Products_Filter.png)
- [Sample Product 01](docs/screenshots/Products/Sample_Product_01.png)
- [Sample Product 01 Reviews](docs/screenshots/Products/Sample_Product_01_Review.png)
- [Sample Product 02](docs/screenshots/Products/Sample_Product_02.png)
- [Sample Product 02 Reviews](docs/screenshots/Products/Sample_Product_02_Review.png)

### Cart, Wishlist and Orders

- [Shopping Cart](docs/screenshots/Cart%2CWishlist%26Order%20page/Cart_page.png)
- [Checkout](docs/screenshots/Cart%2CWishlist%26Order%20page/Checkout_page.png)
- [My Orders](docs/screenshots/Cart%2CWishlist%26Order%20page/My_Orders_Page.png)
- [Orders](docs/screenshots/Cart%2CWishlist%26Order%20page/Orders_page.png)
- [Wishlist](docs/screenshots/Cart%2CWishlist%26Order%20page/Wishlist_page.png)

### Profile and Admin

- [My Profile](docs/screenshots/Profile%20and%20Admin/My_Profile_Page.png)
- [Admin Dashboard](docs/screenshots/Profile%20and%20Admin/Admin_Dashboard.png)
- [Category Management](docs/screenshots/Profile%20and%20Admin/Category_Management.png)
- [Product Management 01](docs/screenshots/Profile%20and%20Admin/Product_Management_01.png)
- [Product Management 02](docs/screenshots/Profile%20and%20Admin/Product_Management_02.png)
- [Customer Order Management](docs/screenshots/Profile%20and%20Admin/Customer_Order_Management.png)
- [Sample Order](docs/screenshots/Profile%20and%20Admin/Sample_Order.png)
- [Reviews Management](docs/screenshots/Profile%20and%20Admin/Reviews_Page.png)

[View the complete screenshot directory guide](docs/screenshots/README.md).

## Testing

Run the automated test suite:

```bash
npm test
```

The project uses Node.js's built-in test runner.

## Security Notes

- Passwords are hashed using bcryptjs.
- JWT authentication protects private endpoints.
- Admin routes enforce role-based authorization.
- Login and registration endpoints use rate limiting.
- SQLite foreign-key constraints are enabled.
- Environment secrets should remain outside version control.

JWTs are currently stored in browser localStorage. Before public production deployment, consider migrating to secure HttpOnly cookies with CSRF protection and implementing a strict Content Security Policy.

Production deployment also requires HTTPS and appropriate payment gateway configuration.

## Project Documentation

| Document | Location |
|---|---|
| Main README | `README.md` |
| API Documentation | `docs/API_DOCUMENTATION.md` |
| Postman Collection | `docs/ShopEasy.postman_collection.json` |
| ER Diagram | `docs/ER_DIAGRAM.md` |
| Screenshot Guide | `docs/screenshots/README.md` |

---

**ShopEasy – E-Commerce Application**

Developed as a full-stack web development internship project.
