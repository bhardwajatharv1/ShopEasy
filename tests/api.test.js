const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const { runMigration } = require('../server/migrations/001_major_features');
const { runShippingMigration } = require('../server/migrations/002_structured_shipping');
const { runGalleryAndCategoryImageMigration } = require('../server/migrations/004_product_gallery_and_category_images');

const VALID_SHIPPING = {
    shipping_name: 'Alice Customer',
    shipping_phone: '+91 98765-43210',
    shipping_street: '123 MG Road, Indiranagar',
    shipping_city: 'Bengaluru',
    shipping_state: 'Karnataka',
    shipping_pincode: '560038'
};

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopeasy-test-'));
const tempDbPath = path.join(tempDir, 'shopeasy-test.db');

// Initialize isolated test database from schema.sql and seed.sql
const initDb = new Database(tempDbPath);
initDb.pragma('foreign_keys = ON');
initDb.exec(fs.readFileSync(path.join(__dirname, '../server/schema.sql'), 'utf8'));
initDb.exec(fs.readFileSync(path.join(__dirname, '../server/seed.sql'), 'utf8'));
const adminHash = bcrypt.hashSync('AdminPass123!', 10);
initDb.prepare(
    "INSERT INTO users (name, email, password, role, account_status) VALUES ('Test Admin', 'admin@test.local', ?, 'admin', 'active')"
).run(adminHash);
initDb.close();

process.env.NODE_ENV = 'test';
process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = 'test_secret_key_that_is_definitely_longer_than_32_characters_12345';
process.env.PORT = '0';

const app = require('../server/app');

let server;
let baseUrl;
let customerToken;
let otherCustomerToken;
let adminToken;
let createdProductId;
let createdCategoryId;
let placedOrderId;

test.before(async () => {
    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const { port } = server.address();
            baseUrl = `http://127.0.0.1:${port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    try {
        require('../server/db').close();
    } catch (_) {
        // Ignore if already closed
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
});

async function api(route, options = {}) {
    const res = await fetch(`${baseUrl}${route}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
        }
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, headers: res.headers, body };
}

test('startup rejects placeholder and short JWT_SECRET', () => {
    for (const badSecret of ['replace_with_a_long_random_secret', 'short']) {
        const result = spawnSync(process.execPath, [path.join(__dirname, '../server/app.js')], {
            env: { ...process.env, JWT_SECRET: badSecret, DB_PATH: tempDbPath },
            encoding: 'utf8'
        });
        assert.notEqual(result.status, 0);
    }
});

test('additive migration safely upgrades legacy schema, preserves data, and is idempotent', () => {
    const legacyDbPath = path.join(tempDir, 'legacy-test.db');
    const legacyDb = new Database(legacyDbPath);
    legacyDb.pragma('foreign_keys = ON');
    legacyDb.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, description TEXT);
        CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER, name TEXT NOT NULL, description TEXT, price REAL NOT NULL, stock INTEGER NOT NULL DEFAULT 0, image TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE carts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL UNIQUE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE cart_items (id INTEGER PRIMARY KEY AUTOINCREMENT, cart_id INTEGER NOT NULL, product_id INTEGER NOT NULL, quantity INTEGER NOT NULL DEFAULT 1);
        CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, total_amount REAL NOT NULL, status TEXT NOT NULL DEFAULT 'Pending', payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery', shipping_address TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);
        CREATE TABLE order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL, product_id INTEGER, product_name TEXT NOT NULL, price REAL NOT NULL, quantity INTEGER NOT NULL);
        INSERT INTO users (name, email, password, role) VALUES ('Legacy User', 'legacy@test.local', 'hash', 'customer');
        INSERT INTO orders (user_id, total_amount, status, payment_method, shipping_address) VALUES
            (1, 100, 'Cancelled', 'Cash on Delivery', 'Legacy Addr 1'),
            (1, 200, 'Delivered', 'Cash on Delivery', 'Legacy Addr 2'),
            (1, 300, 'Pending', 'Cash on Delivery', 'Legacy Addr 3'),
            (1, 400, 'Placed', 'Cash on Delivery', 'Legacy Addr 4'),
            (1, 500, 'Processing', 'Cash on Delivery', 'Legacy Addr 5'),
            (1, 600, 'Shipped', 'Cash on Delivery', 'Legacy Addr 6');
    `);
    legacyDb.close();

    const first = runMigration(legacyDbPath, { createBackup: true });
    assert.equal(first.success, true);
    assert.equal(first.rebuiltUsersTable, true);
    assert.ok(fs.existsSync(first.backupPath));

    // Verify historical COD payment_status mapping (no fabricated Paid history)
    const afterFirst = new Database(legacyDbPath);
    const mapped = afterFirst.prepare('SELECT status, payment_status FROM orders ORDER BY id ASC').all();
    assert.deepEqual(mapped, [
        { status: 'Cancelled', payment_status: 'Cancelled' },
        { status: 'Delivered', payment_status: 'Unknown' },
        { status: 'Pending', payment_status: 'Pending' },
        { status: 'Placed', payment_status: 'Pending' },
        { status: 'Processing', payment_status: 'Pending' },
        { status: 'Shipped', payment_status: 'Pending' }
    ]);
    // Simulate a recorded Paid order before second run to verify backfill does not overwrite existing rows
    afterFirst.prepare("UPDATE orders SET payment_status = 'Paid' WHERE status = 'Shipped'").run();
    afterFirst.close();

    // Running again must be idempotent and preserve existing payment_status
    const second = runMigration(legacyDbPath, { createBackup: false });
    assert.equal(second.success, true);
    assert.equal(second.rebuiltUsersTable, false);

    // Apply migration 002 (structured shipping) twice to verify idempotency & backup
    const ship1 = runShippingMigration(legacyDbPath, { createBackup: true });
    assert.equal(ship1.success, true);
    assert.ok(fs.existsSync(ship1.backupPath));
    assert.ok(ship1.addedColumns.includes('orders.shipping_pincode'));

    const ship2 = runShippingMigration(legacyDbPath, { createBackup: false });
    assert.equal(ship2.success, true);
    assert.equal(ship2.addedColumns.length, 0);

    const migrated = new Database(legacyDbPath, { readonly: true });
    const legacyUser = migrated.prepare('SELECT * FROM users WHERE email = ?').get('legacy@test.local');
    assert.equal(legacyUser.name, 'Legacy User');
    assert.equal(legacyUser.account_status, 'active');
    const preservedPaid = migrated.prepare("SELECT payment_status FROM orders WHERE status = 'Shipped'").get();
    assert.equal(preservedPaid.payment_status, 'Paid');
    assert.deepEqual(migrated.pragma('integrity_check'), [{ integrity_check: 'ok' }]);
    assert.deepEqual(migrated.pragma('foreign_key_check'), []);
    migrated.close();
});

test('seed.sql populates at least 3 categories and 15 distinct products on isolated DB', () => {
    const db = new Database(tempDbPath, { readonly: true });
    const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
    const prodCount = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
    const distinctNames = db.prepare('SELECT COUNT(DISTINCT name) AS c FROM products').get().c;
    assert.ok(catCount >= 3, `Expected >= 3 categories, got ${catCount}`);
    assert.ok(prodCount >= 15, `Expected >= 15 products, got ${prodCount}`);
    assert.equal(distinctNames, prodCount);
    assert.deepEqual(db.pragma('integrity_check'), [{ integrity_check: 'ok' }]);
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    db.close();
});

test('health endpoint returns ok and security headers', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
});

test('customer registration, duplicate rejection, login, and profile', async () => {
    const reg = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
            name: 'Alice Customer',
            email: 'alice@test.local',
            password: 'Password123!'
        })
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.body.token);
    assert.equal(reg.body.user.password, undefined);
    customerToken = reg.body.token;

    // 6-character password registration (AUTH-1) & profile update (AUTH-7)
    const reg6 = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
            name: 'SixChar User',
            email: 'sixchar@test.local',
            password: 'Pass12'
        })
    });
    assert.equal(reg6.status, 201);

    const meRes = await api('/api/auth/me', {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, 'alice@test.local');

    const updateProf = await api('/api/auth/profile', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ name: 'Alice Updated', address: '42 MG Road, Bengaluru' })
    });
    assert.equal(updateProf.status, 200);
    assert.equal(updateProf.body.user.name, 'Alice Updated');
    assert.equal(updateProf.body.user.address, '42 MG Road, Bengaluru');

    const dup = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
            name: 'Alice Duplicate',
            email: 'alice@test.local',
            password: 'Password123!'
        })
    });
    assert.equal(dup.status, 409);

    const reg2 = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
            name: 'Bob Customer',
            email: 'bob@test.local',
            password: 'Password123!'
        })
    });
    assert.equal(reg2.status, 201);
    otherCustomerToken = reg2.body.token;

    const badLogin = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'alice@test.local', password: 'WrongPassword' })
    });
    assert.equal(badLogin.status, 401);

    const profile = await api('/api/auth/profile', {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(profile.status, 200);
    assert.equal(profile.body.user.email, 'alice@test.local');
    assert.equal(profile.body.user.password, undefined);
    assert.ok(profile.body.user.created_at);
});

test('public products pagination, search, category filter, price filter, and sorting', async () => {
    // Default pagination: 8 products per page out of 15
    const page1 = await api('/api/products');
    assert.equal(page1.status, 200);
    assert.equal(page1.body.products.length, 8);
    assert.equal(page1.body.totalProducts, 15);
    assert.equal(page1.body.currentPage, 1);
    assert.equal(page1.body.pageSize, 8);
    assert.equal(page1.body.totalPages, 2);

    const page2 = await api('/api/products?page=2&limit=8');
    assert.equal(page2.status, 200);
    assert.equal(page2.body.products.length, 7);
    assert.equal(page2.body.currentPage, 2);

    // Out-of-range page returns empty gracefully
    const emptyPage = await api('/api/products?page=99&limit=8');
    assert.equal(emptyPage.status, 200);
    assert.equal(emptyPage.body.products.length, 0);

    // Invalid page and limit rejected
    assert.equal((await api('/api/products?page=0')).status, 400);
    assert.equal((await api('/api/products?page=abc')).status, 400);
    assert.equal((await api('/api/products?limit=101')).status, 400);

    // Filtered + sorted + paginated
    const catPaged = await api('/api/products?category=1&sort=price_asc&page=1&limit=2');
    assert.equal(catPaged.status, 200);
    assert.equal(catPaged.body.products.length, 2);
    assert.equal(catPaged.body.totalProducts, 3);
    assert.equal(catPaged.body.totalPages, 2);
    assert.ok(catPaged.body.products[0].price <= catPaged.body.products[1].price);

    const search = await api('/api/products?search=Headphones');
    assert.equal(search.status, 200);
    assert.equal(search.body.products.length, 1);
    assert.equal(search.body.products[0].name, 'Wireless Headphones');

    const sorted = await api('/api/products?sort=price_asc&limit=15');
    assert.equal(sorted.status, 200);
    assert.ok(sorted.body.products[0].price <= sorted.body.products[1].price);

    const range = await api('/api/products?minPrice=1000&maxPrice=2000&limit=15');
    assert.equal(range.status, 200);
    assert.ok(range.body.products.every((p) => p.price >= 1000 && p.price <= 2000));

    const badCat = await api('/api/products?category=true');
    assert.equal(badCat.status, 400);

    const cats = await api('/api/categories');
    assert.equal(cats.status, 200);
    assert.equal(cats.body.categories.length, 5);
    assert.ok('product_count' in cats.body.categories[0]);
    assert.ok('total_stock' in cats.body.categories[0]);
});

test('wishlist CRUD, duplicate prevention, and authorization', async () => {
    const unauth = await api('/api/wishlist');
    assert.equal(unauth.status, 401);

    const add = await api('/api/wishlist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 1 })
    });
    assert.equal(add.status, 201);

    const dup = await api('/api/wishlist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 1 })
    });
    assert.equal(dup.status, 409);

    const missingProd = await api('/api/wishlist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 99999 })
    });
    assert.equal(missingProd.status, 404);

    const list = await api('/api/wishlist', {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(list.status, 200);
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].product_id, 1);

    const remove = await api('/api/wishlist/1', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(remove.status, 200);
});

test('cart validation, checkout transaction, ownership, and cancellation stock restore', async () => {
    const unauth = await api('/api/cart');
    assert.equal(unauth.status, 401);

    const boolId = await api('/api/cart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: true, quantity: 1 })
    });
    assert.equal(boolId.status, 400);

    const overStock = await api('/api/cart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 1, quantity: 999 })
    });
    assert.equal(overStock.status, 400);

    const add = await api('/api/cart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 1, quantity: 2 })
    });
    assert.equal(add.status, 200);

    // Reject invalid shipping phone & PIN code
    const badPhone = await api('/api/orders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ ...VALID_SHIPPING, shipping_phone: '1234567890' })
    });
    assert.equal(badPhone.status, 400);

    const badPin = await api('/api/orders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ ...VALID_SHIPPING, shipping_pincode: '056001' })
    });
    assert.equal(badPin.status, 400);

    const order = await api('/api/orders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify(VALID_SHIPPING)
    });
    assert.equal(order.status, 201);
    placedOrderId = order.body.order.id;

    // Verify structured shipping saved on order
    const orderDetail = await api(`/api/orders/${placedOrderId}`, {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(orderDetail.status, 200);
    assert.equal(orderDetail.body.order.shipping_phone, '9876543210');
    assert.equal(orderDetail.body.order.shipping_pincode, '560038');

    const prodAfterOrder = await api('/api/products/1');
    assert.equal(prodAfterOrder.body.product.stock, 23);

    const cartAfter = await api('/api/cart', {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(cartAfter.body.items.length, 0);

    const otherView = await api(`/api/orders/${placedOrderId}`, {
        headers: { Authorization: `Bearer ${otherCustomerToken}` }
    });
    assert.equal(otherView.status, 404);

    const otherCancel = await api(`/api/orders/${placedOrderId}/cancel`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${otherCustomerToken}` }
    });
    assert.equal(otherCancel.status, 404);

    const cancel = await api(`/api/orders/${placedOrderId}/cancel`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(cancel.status, 200);

    const prodAfterCancel = await api('/api/products/1');
    assert.equal(prodAfterCancel.body.product.stock, 25);
});

test('admin authorization, product/category validation, and order status transitions', async () => {
    const custAdmin = await api('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(custAdmin.status, 403);

    const login = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'admin@test.local', password: 'AdminPass123!' })
    });
    assert.equal(login.status, 200);
    adminToken = login.body.token;

    const badImg = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: 1,
            name: 'Bad Image Product',
            description: 'Valid description',
            price: 100,
            stock: 5,
            image: 'javascript:alert(1)'
        })
    });
    assert.equal(badImg.status, 400);

    const badCatBool = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: true,
            name: 'Bool Cat Product',
            description: 'Valid description',
            price: 100,
            stock: 5
        })
    });
    assert.equal(badCatBool.status, 400);

    const catRes = await api('/api/admin/categories', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Test Gadgets', description: 'Temporary test category' })
    });
    assert.equal(catRes.status, 201);
    createdCategoryId = catRes.body.category.id;

    const prodRes = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: createdCategoryId,
            name: 'Test Speaker',
            description: 'Portable Bluetooth speaker',
            price: 1299,
            stock: 10,
            image: 'https://example.com/speaker.jpg'
        })
    });
    assert.equal(prodRes.status, 201);
    createdProductId = prodRes.body.product.id;

    const delCatBlocked = await api(`/api/admin/categories/${createdCategoryId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delCatBlocked.status, 409);

    const delProd = await api(`/api/admin/products/${createdProductId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delProd.status, 200);

    const delCat = await api(`/api/admin/categories/${createdCategoryId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delCat.status, 200);

    const missingOrder = await api('/api/admin/orders/99999/status', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Processing' })
    });
    assert.equal(missingOrder.status, 404);

    // Part 4 REST API aliases: GET /api/admin/stats, POST/PUT/DELETE /api/products & /api/categories, PATCH status
    const statsRes = await api('/api/admin/stats', {
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(statsRes.status, 200);
    assert.ok('totalProducts' in statsRes.body.statistics);

    const custProdPost = await api('/api/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ category_id: 1, name: 'Blocked', description: 'Blocked', price: 10, stock: 1 })
    });
    assert.equal(custProdPost.status, 403);

    const aliasCat = await api('/api/categories', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'Alias Category', description: 'Via /api/categories' })
    });
    assert.equal(aliasCat.status, 201);
    const aliasCatId = aliasCat.body.category.id;

    const aliasProd = await api('/api/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ category_id: aliasCatId, name: 'Alias Product', description: 'Via /api/products', price: 299, stock: 5 })
    });
    assert.equal(aliasProd.status, 201);
    const aliasProdId = aliasProd.body.product.id;

    assert.equal((await api(`/api/products/${aliasProdId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    })).status, 200);
    assert.equal((await api(`/api/categories/${aliasCatId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    })).status, 200);
});

test('order status transition matrix enforces allowed and rejected transitions (Pending, Placed, Shipped, Delivered, Cancelled)', async () => {
    // 1. Place order for product 1 -> Pending; test direct Pending -> Shipped and rejected transitions
    await api('/api/cart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 1, quantity: 1 })
    });
    const order1 = await api('/api/orders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify(VALID_SHIPPING)
    });
    assert.equal(order1.status, 201);
    const oid1 = order1.body.order.id;

    // Pending -> Delivered directly must be rejected
    assert.equal((await api(`/api/admin/orders/${oid1}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Delivered' })
    })).status, 400);

    // Pending -> Shipped (allowed) -> Cancelled (rejected) -> Delivered (allowed) -> Cancelled (rejected)
    assert.equal((await api(`/api/admin/orders/${oid1}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Shipped' })
    })).status, 200);

    assert.equal((await api(`/api/admin/orders/${oid1}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Cancelled' })
    })).status, 400);

    assert.equal((await api(`/api/admin/orders/${oid1}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Delivered' })
    })).status, 200);

    assert.equal((await api(`/api/admin/orders/${oid1}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Cancelled' })
    })).status, 400);

    // 2. Legacy "Placed" status order supports Placed -> Cancelled (customer cancel + stock restore) & Placed -> Shipped
    const dbConn = new Database(tempDbPath);
    const custRow = dbConn.prepare("SELECT id FROM users WHERE email = 'alice@test.local'").get();
    const placedRes = dbConn.prepare(`
        INSERT INTO orders (user_id, total_amount, status, payment_method, payment_status, payment_provider, shipping_address)
        VALUES (?, 1499, 'Placed', 'Cash on Delivery', 'Pending', 'cod', 'Legacy Address, Bengaluru 560001')
    `).run(custRow.id);
    const legacyPlacedId = Number(placedRes.lastInsertRowid);
    dbConn.prepare(
        "INSERT INTO order_items (order_id, product_id, product_name, price, quantity) VALUES (?, 1, 'Wireless Headphones', 1499, 1)"
    ).run(legacyPlacedId);
    dbConn.close();

    const stockBeforeLegacyCancel = (await api('/api/products/1')).body.product.stock;
    const cancelPlaced = await api(`/api/orders/${legacyPlacedId}/cancel`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(cancelPlaced.status, 200);
    assert.equal((await api('/api/products/1')).body.product.stock, stockBeforeLegacyCancel + 1);

    // Terminal Cancelled -> Shipped must be rejected
    assert.equal((await api(`/api/admin/orders/${legacyPlacedId}/status`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ status: 'Shipped' })
    })).status, 400);
});

test('reviews require delivered purchase, prevent duplicates, enforce ownership, and allow admin moderation', async () => {
    // Not delivered yet -> 403
    const earlyReview = await api('/api/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 2, rating: 5, comment: 'Great smartwatch!' })
    });
    assert.equal(earlyReview.status, 403);

    // Customer places order for product 2 and admin delivers it
    await api('/api/cart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 2, quantity: 1 })
    });
    const order = await api('/api/orders', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify(VALID_SHIPPING)
    });
    assert.equal(order.status, 201);
    const oid = order.body.order.id;

    for (const nextStatus of ['Processing', 'Shipped', 'Delivered']) {
        const up = await api(`/api/admin/orders/${oid}/status`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ status: nextStatus })
        });
        assert.equal(up.status, 200);
    }

    // Invalid rating rejected
    const badRating = await api('/api/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 2, rating: 6, comment: 'Invalid rating test' })
    });
    assert.equal(badRating.status, 400);

    // Valid review succeeds
    const created = await api('/api/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 2, rating: 5, comment: 'Excellent battery life and display!' })
    });
    assert.equal(created.status, 201);
    const reviewId = created.body.review.id;

    // Duplicate review rejected
    const dup = await api('/api/reviews', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 2, rating: 4, comment: 'Trying duplicate review' })
    });
    assert.equal(dup.status, 409);

    // Other customer cannot edit or delete
    const otherEdit = await api(`/api/reviews/${reviewId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${otherCustomerToken}` },
        body: JSON.stringify({ rating: 1, comment: 'Tampered review' })
    });
    assert.equal(otherEdit.status, 403);

    // Owner edits review
    const ownerEdit = await api(`/api/reviews/${reviewId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ rating: 4, comment: 'Updated: very good smartwatch overall.' })
    });
    assert.equal(ownerEdit.status, 200);

    // Public summary reflects 1 review with 4.0 rating
    const pub = await api('/api/reviews/product/2');
    assert.equal(pub.status, 200);
    assert.equal(pub.body.reviewCount, 1);
    assert.equal(pub.body.averageRating, 4);

    // Admin moderates (deletes) review
    const modDel = await api(`/api/admin/reviews/${reviewId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(modDel.status, 200);
});

test('three-role architecture: seller/super-admin endpoints removed, admin-only catalog control', async () => {
    // Seller registration endpoint no longer exists
    const sellerReg = await api('/api/auth/register-seller', {
        method: 'POST',
        body: JSON.stringify({
            name: 'Seller One',
            store_name: 'OneStore',
            email: 'seller1@test.local',
            password: 'Password123!'
        })
    });
    assert.equal(sellerReg.status, 404);

    // Seller and super-admin API namespaces are gone entirely
    for (const route of [
        '/api/seller/dashboard',
        '/api/seller/products',
        '/api/super-admin/dashboard',
        '/api/super-admin/users',
        '/api/super-admin/reviews'
    ]) {
        const res = await api(route, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(res.status, 404, `${route} should not exist`);
    }

    // Admin still fully controls catalog: create + delete a product
    const adminProd = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: 1,
            name: 'Admin Managed Product',
            description: 'Created by admin',
            price: 100,
            stock: 3
        })
    });
    assert.equal(adminProd.status, 201);
    const adminProdId = adminProd.body.product.id;

    // Customer cannot manage products
    const custProd = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({
            category_id: 1,
            name: 'Customer Product',
            description: 'Should be blocked',
            price: 100,
            stock: 1
        })
    });
    assert.equal(custProd.status, 403);

    const delProd = await api(`/api/admin/products/${adminProdId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(delProd.status, 200);
});

test('Razorpay payment config, order creation, HMAC verification, failure & duplicate protection', async () => {
    // 1. Without credentials, Razorpay is disabled
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;

    const cfgDisabled = await api('/api/payments/config', {
        headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(cfgDisabled.status, 200);
    assert.equal(cfgDisabled.body.codEnabled, true);
    assert.equal(cfgDisabled.body.razorpayEnabled, false);

    // 2. With test credentials + mocked Razorpay API fetch
    process.env.RAZORPAY_KEY_ID = 'rzp_test_1234567890';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_1234567890';

    await api('/api/cart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${customerToken}` },
        body: JSON.stringify({ productId: 4, quantity: 2 })
    });

    const originalFetch = global.fetch;
    global.fetch = async (url, init) => {
        if (String(url).startsWith('https://api.razorpay.com/v1/orders')) {
            return {
                ok: true,
                json: async () => ({ id: 'order_rzp_test_001', amount: 119800, currency: 'INR' })
            };
        }
        return originalFetch(url, init);
    };

    try {
        const createOrder = await api('/api/payments/razorpay/create-order', {
            method: 'POST',
            headers: { Authorization: `Bearer ${customerToken}` },
            body: JSON.stringify(VALID_SHIPPING)
        });
        assert.equal(createOrder.status, 201);
        assert.equal(createOrder.body.providerOrderId, 'order_rzp_test_001');
        assert.equal(createOrder.body.amountInPaise, 119800);

        // Invalid signature rejected, stock untouched (40)
        const badVerify = await api('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: { Authorization: `Bearer ${customerToken}` },
            body: JSON.stringify({
                razorpay_order_id: 'order_rzp_test_001',
                razorpay_payment_id: 'pay_rzp_test_001',
                razorpay_signature: 'invalid_signature'
            })
        });
        assert.equal(badVerify.status, 400);

        const prodBeforeValid = await api('/api/products/4');
        assert.equal(prodBeforeValid.body.product.stock, 40);

        // Valid HMAC-SHA256 signature succeeds and creates Paid order
        const validSig = crypto
            .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
            .update('order_rzp_test_001|pay_rzp_test_001')
            .digest('hex');

        const goodVerify = await api('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: { Authorization: `Bearer ${customerToken}` },
            body: JSON.stringify({
                razorpay_order_id: 'order_rzp_test_001',
                razorpay_payment_id: 'pay_rzp_test_001',
                razorpay_signature: validSig
            })
        });
        assert.equal(goodVerify.status, 201);
        assert.equal(goodVerify.body.order.payment_status, 'Paid');

        const prodAfterValid = await api('/api/products/4');
        assert.equal(prodAfterValid.body.product.stock, 38);

        // Replay with same payment_id is idempotent (no double decrement)
        const replay = await api('/api/payments/razorpay/verify', {
            method: 'POST',
            headers: { Authorization: `Bearer ${customerToken}` },
            body: JSON.stringify({
                razorpay_order_id: 'order_rzp_test_001',
                razorpay_payment_id: 'pay_rzp_test_001',
                razorpay_signature: validSig
            })
        });
        assert.equal(replay.status, 200);
        const prodAfterReplay = await api('/api/products/4');
        assert.equal(prodAfterReplay.body.product.stock, 38);

        // paidOnlineValue must count ONLY Razorpay Paid orders (1198), excluding Delivered COD orders
        const paidOnlineValue = require('../server/db')
            .prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total
                      FROM orders
                      WHERE payment_provider = 'razorpay'
                        AND payment_status = 'Paid'
                        AND status != 'Cancelled'`)
            .get().total;
        assert.equal(paidOnlineValue, 1198);
    } finally {
        global.fetch = originalFetch;
        delete process.env.RAZORPAY_KEY_ID;
        delete process.env.RAZORPAY_KEY_SECRET;
    }
});

test('multi-image product gallery (max 4), custom category images, and migration 004 idempotency', async () => {
    // 1. Category creation with custom image & invalid scheme rejection
    const badCatImg = await api('/api/admin/categories', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            name: 'BadImgCat',
            description: 'Should fail',
            image: 'javascript:alert(1)'
        })
    });
    assert.equal(badCatImg.status, 400);

    const catWithImg = await api('/api/admin/categories', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            name: 'Gallery Test Cat',
            description: 'Category with custom image',
            image: 'https://example.com/cat-banner.jpg'
        })
    });
    assert.equal(catWithImg.status, 201);
    assert.equal(catWithImg.body.category.image, 'https://example.com/cat-banner.jpg');
    const galleryCatId = catWithImg.body.category.id;

    // Remove custom category image -> reverts to null (fallback used on homepage)
    const catImgRemoved = await api(`/api/admin/categories/${galleryCatId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            name: 'Gallery Test Cat',
            description: 'Category without custom image',
            image: null
        })
    });
    assert.equal(catImgRemoved.status, 200);
    assert.equal(catImgRemoved.body.category.image, null);

    // 2. Reject > 4 images array
    const tooMany = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: galleryCatId,
            name: 'Too Many Images',
            description: 'Should be rejected',
            price: 499,
            stock: 5,
            images: [
                'https://example.com/1.jpg',
                'https://example.com/2.jpg',
                'https://example.com/3.jpg',
                'https://example.com/4.jpg',
                'https://example.com/5.jpg'
            ]
        })
    });
    assert.equal(tooMany.status, 400);

    // 3. Create product with 1 image (backward compatible)
    const oneImg = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: galleryCatId,
            name: 'Single Image Product',
            description: 'Only primary image provided',
            price: 599,
            stock: 10,
            image: 'https://example.com/single.jpg'
        })
    });
    assert.equal(oneImg.status, 201);
    assert.deepEqual(oneImg.body.product.images, ['https://example.com/single.jpg']);

    // 4. Create product with 4 images & edit to remove 2
    const fourImg = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: galleryCatId,
            name: 'Four Image Product',
            description: 'Full 4-slot gallery',
            price: 1999,
            stock: 8,
            image: 'https://example.com/g1.jpg',
            image_2: 'https://example.com/g2.jpg',
            image_3: 'https://example.com/g3.jpg',
            image_4: 'https://example.com/g4.jpg'
        })
    });
    assert.equal(fourImg.status, 201);
    assert.equal(fourImg.body.product.images.length, 4);
    const fourProdId = fourImg.body.product.id;

    const updatedTwoImg = await api(`/api/admin/products/${fourProdId}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: galleryCatId,
            name: 'Four Image Product',
            description: 'Now 2 images',
            price: 1999,
            stock: 8,
            image: 'https://example.com/g1.jpg',
            image_2: 'https://example.com/g2.jpg',
            image_3: null,
            image_4: null
        })
    });
    assert.equal(updatedTwoImg.status, 200);
    assert.deepEqual(updatedTwoImg.body.product.images, [
        'https://example.com/g1.jpg',
        'https://example.com/g2.jpg'
    ]);

    // Clean up test products & category
    await api(`/api/admin/products/${oneImg.body.product.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    await api(`/api/admin/products/${fourProdId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    await api(`/api/admin/categories/${galleryCatId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });

    // 5. Verify migration 004 idempotency on an isolated DB
    const m4DbPath = path.join(tempDir, 'mig004-test.db');
    const m4Init = new Database(m4DbPath);
    m4Init.exec(`
        CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, description TEXT);
        CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER, name TEXT NOT NULL, description TEXT, price REAL NOT NULL, stock INTEGER NOT NULL DEFAULT 0, image TEXT);
        INSERT INTO categories (name, description) VALUES ('Electronics', 'Gadgets');
        INSERT INTO products (category_id, name, description, price, stock, image) VALUES (1, 'Headphones', 'Audio', 1499, 10, 'https://example.com/hp.jpg');
    `);
    m4Init.close();

    const m4First = runGalleryAndCategoryImageMigration(m4DbPath, { createBackup: true });
    assert.equal(m4First.success, true);
    assert.equal(m4First.addedColumns.length, 4);
    assert.ok(fs.existsSync(m4First.backupPath));

    const m4Second = runGalleryAndCategoryImageMigration(m4DbPath, { createBackup: false });
    assert.equal(m4Second.success, true);
    assert.equal(m4Second.addedColumns.length, 0);
});

test('direct image uploads via Multer enforce auth, types, 5MB limit, max 4 files, static serving, and safe orphan cleanup', async () => {
    const publicRoot = path.resolve(__dirname, '../public');
    const tinyPng = Buffer.from(
        '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
        'hex'
    );

    const uploadForm = async (endpoint, formData, token) => {
        const res = await fetch(`${baseUrl}${endpoint}`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData
        });
        const body = await res.json().catch(() => ({}));
        return { status: res.status, body };
    };

    // 1. Auth checks
    const noAuthForm = new FormData();
    noAuthForm.append('image', new Blob([tinyPng], { type: 'image/png' }), 'test.png');
    assert.equal((await uploadForm('/api/admin/uploads/categories', noAuthForm, null)).status, 401);
    assert.equal((await uploadForm('/api/admin/uploads/categories', noAuthForm, customerToken)).status, 403);

    // 2. Invalid file type rejected (400)
    const badType = new FormData();
    badType.append('images', new Blob(['hello'], { type: 'text/plain' }), 'evil.txt');
    assert.equal((await uploadForm('/api/admin/uploads/products', badType, adminToken)).status, 400);

    // 3. Oversized > 5 MB file rejected (413)
    const bigBuf = Buffer.alloc(5 * 1024 * 1024 + 1024, 1);
    const bigForm = new FormData();
    bigForm.append('images', new Blob([bigBuf], { type: 'image/png' }), 'huge.png');
    assert.equal((await uploadForm('/api/admin/uploads/products', bigForm, adminToken)).status, 413);

    // 4. More than 4 product images rejected (400)
    const fiveForm = new FormData();
    for (let i = 1; i <= 5; i += 1) {
        fiveForm.append('images', new Blob([tinyPng], { type: 'image/png' }), `img${i}.png`);
    }
    assert.equal((await uploadForm('/api/admin/uploads/products', fiveForm, adminToken)).status, 400);

    // 5. Upload 1 product image & verify Express static serves it (200)
    const oneForm = new FormData();
    oneForm.append('images', new Blob([tinyPng], { type: 'image/png' }), 'single.png');
    const oneRes = await uploadForm('/api/admin/uploads/products', oneForm, adminToken);
    assert.equal(oneRes.status, 201);
    assert.equal(oneRes.body.images.length, 1);
    const uploadedProdUrl = oneRes.body.images[0];
    assert.match(uploadedProdUrl, /^\/uploads\/products\/[a-f0-9-]+\.png$/);
    assert.equal((await fetch(`${baseUrl}${uploadedProdUrl}`)).status, 200);

    // 6. Upload 4 product images (201)
    const fourForm = new FormData();
    for (let i = 1; i <= 4; i += 1) {
        fourForm.append('images', new Blob([tinyPng], { type: 'image/png' }), `four-${i}.png`);
    }
    const fourRes = await uploadForm('/api/admin/uploads/products', fourForm, adminToken);
    assert.equal(fourRes.status, 201);
    assert.equal(fourRes.body.images.length, 4);

    // 7. Create two products sharing uploadedProdUrl; deleting one must NOT delete shared file; deleting second DOES delete it
    const p1 = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: 1,
            name: 'Shared Img 1',
            description: 'First product sharing upload',
            price: 100,
            stock: 5,
            image: uploadedProdUrl
        })
    });
    const p2 = await api('/api/admin/products', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            category_id: 1,
            name: 'Shared Img 2',
            description: 'Second product sharing upload',
            price: 150,
            stock: 5,
            image: uploadedProdUrl
        })
    });
    assert.equal(p1.status, 201);
    assert.equal(p2.status, 201);

    const diskPath = path.join(publicRoot, uploadedProdUrl.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(diskPath));

    await api(`/api/admin/products/${p1.body.product.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.ok(fs.existsSync(diskPath), 'Shared image must not be deleted while still referenced');

    await api(`/api/admin/products/${p2.body.product.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(fs.existsSync(diskPath), false, 'Unreferenced image should be cleaned up');

    // Clean up the 4 extra uploaded files created in step 6
    for (const u of fourRes.body.images) {
        const fp = path.join(publicRoot, u.replace(/^\/+/, ''));
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }

    // 8. Category image upload, assign, remove -> orphan cleaned up
    const catForm = new FormData();
    catForm.append('image', new Blob([tinyPng], { type: 'image/png' }), 'cat.png');
    const catUpload = await uploadForm('/api/admin/uploads/categories', catForm, adminToken);
    assert.equal(catUpload.status, 201);
    const catImgUrl = catUpload.body.image;
    assert.match(catImgUrl, /^\/uploads\/categories\/[a-f0-9-]+\.png$/);
    const catDiskPath = path.join(publicRoot, catImgUrl.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(catDiskPath));

    const catCreated = await api('/api/admin/categories', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            name: 'Upload Cat Test',
            description: 'Testing category upload cleanup',
            image: catImgUrl
        })
    });
    assert.equal(catCreated.status, 201);

    await api(`/api/admin/categories/${catCreated.body.category.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(fs.existsSync(catDiskPath), false, 'Unreferenced category image should be cleaned up');
});
