const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function getColumnNames(db, tableName) {
    return db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
}

function runMigration(targetDbPath, options = {}) {
    const { createBackup = true } = options;

    if (!fs.existsSync(targetDbPath)) {
        throw new Error(`Database file not found: ${targetDbPath}`);
    }

    let backupPath = null;
    if (createBackup) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `${targetDbPath}.backup-${timestamp}`;
        fs.copyFileSync(targetDbPath, backupPath);
    }

    const db = new Database(targetDbPath);

    try {
        // 1. Check whether users table needs CHECK constraint expansion for seller & super_admin
        const usersMeta = db
            .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
            .get();

        const needsUserTableRebuild =
            usersMeta &&
            (!usersMeta.sql.includes("'seller'") || !usersMeta.sql.includes("'super_admin'"));

        if (needsUserTableRebuild) {
            db.pragma('foreign_keys = OFF');
            try {
                const rebuildUsers = db.transaction(() => {
                    const userCols = getColumnNames(db, 'users');
                    const hasAccountStatus = userCols.includes('account_status');
                    const hasStoreName = userCols.includes('store_name');

                    db.exec(`
                        CREATE TABLE users_new (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            name TEXT NOT NULL,
                            email TEXT NOT NULL UNIQUE,
                            password TEXT NOT NULL,
                            role TEXT NOT NULL DEFAULT 'customer'
                                CHECK(role IN ('customer', 'seller', 'admin', 'super_admin')),
                            account_status TEXT NOT NULL DEFAULT 'active'
                                CHECK(account_status IN ('pending', 'active', 'rejected', 'suspended')),
                            store_name TEXT,
                            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                        );
                    `);

                    db.exec(`
                        INSERT INTO users_new (id, name, email, password, role, account_status, store_name, created_at)
                        SELECT
                            id,
                            name,
                            email,
                            password,
                            role,
                            ${hasAccountStatus ? 'account_status' : "'active'"},
                            ${hasStoreName ? 'store_name' : 'NULL'},
                            created_at
                        FROM users;
                    `);

                    db.exec('DROP TABLE users;');
                    db.exec('ALTER TABLE users_new RENAME TO users;');
                });
                rebuildUsers();
            } finally {
                db.pragma('foreign_keys = ON');
            }
        } else {
            db.pragma('foreign_keys = ON');
            const userCols = getColumnNames(db, 'users');
            if (!userCols.includes('account_status')) {
                db.exec(
                    "ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active' CHECK(account_status IN ('pending', 'active', 'rejected', 'suspended'))"
                );
            }
            if (!userCols.includes('store_name')) {
                db.exec('ALTER TABLE users ADD COLUMN store_name TEXT');
            }
        }

        // 2. Additive columns on products
        const productCols = getColumnNames(db, 'products');
        if (!productCols.includes('seller_id')) {
            db.exec('ALTER TABLE products ADD COLUMN seller_id INTEGER REFERENCES users(id)');
        }

        // 3. Additive columns on orders
        const orderCols = getColumnNames(db, 'orders');
        const addedPaymentStatus = !orderCols.includes('payment_status');

        if (!orderCols.includes('payment_provider')) {
            db.exec(
                "ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'cod'"
            );
        }
        if (addedPaymentStatus) {
            db.exec(
                "ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK(payment_status IN ('Pending', 'Paid', 'Failed', 'Cancelled', 'Refunded', 'Unknown'))"
            );
            // Backfill historical COD orders accurately without fabricating Paid history
            db.transaction(() => {
                db.exec(
                    "UPDATE orders SET payment_status = 'Cancelled' WHERE status = 'Cancelled' AND payment_provider = 'cod';"
                );
                db.exec(
                    "UPDATE orders SET payment_status = 'Unknown' WHERE status = 'Delivered' AND payment_provider = 'cod';"
                );
            })();
        }
        if (!orderCols.includes('provider_order_id')) {
            db.exec('ALTER TABLE orders ADD COLUMN provider_order_id TEXT');
        }
        if (!orderCols.includes('provider_payment_id')) {
            db.exec('ALTER TABLE orders ADD COLUMN provider_payment_id TEXT');
        }

        // 4. Create new tables & indexes idempotently
        db.exec(`
            CREATE TABLE IF NOT EXISTS wishlists (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                product_id INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(user_id, product_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                product_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL,
                rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
                comment TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(product_id, user_id),
                FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id INTEGER,
                user_id INTEGER NOT NULL,
                provider TEXT NOT NULL DEFAULT 'razorpay',
                provider_order_id TEXT UNIQUE,
                provider_payment_id TEXT UNIQUE,
                provider_signature TEXT,
                amount REAL NOT NULL CHECK(amount >= 0),
                currency TEXT NOT NULL DEFAULT 'INR',
                status TEXT NOT NULL DEFAULT 'created'
                    CHECK(status IN ('created', 'paid', 'failed', 'cancelled')),
                shipping_address TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_products_seller_id ON products(seller_id);
            CREATE INDEX IF NOT EXISTS idx_wishlists_user_id ON wishlists(user_id);
            CREATE INDEX IF NOT EXISTS idx_reviews_product_id ON reviews(product_id);
            CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
        `);

        const integrity = db.pragma('integrity_check');
        const fkCheck = db.pragma('foreign_key_check');

        if (!integrity[0] || integrity[0].integrity_check !== 'ok') {
            throw new Error('Database integrity_check failed after migration.');
        }
        if (fkCheck.length > 0) {
            throw new Error(`Database foreign_key_check found violations: ${JSON.stringify(fkCheck)}`);
        }

        return {
            success: true,
            backupPath,
            rebuiltUsersTable: Boolean(needsUserTableRebuild)
        };
    } finally {
        db.close();
    }
}

if (require.main === module) {
    const dbPath = process.env.DB_PATH || path.join(__dirname, '../shopeasy.db');
    const result = runMigration(dbPath, { createBackup: true });
    console.log('Migration 001 completed successfully:', result);
}

module.exports = { runMigration };
