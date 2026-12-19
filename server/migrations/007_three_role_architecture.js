const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

/**
 * Migration 007: Three-role architecture
 *
 * ShopEasy supports only Guest, Customer and Admin roles. Any legacy
 * 'seller' or 'super_admin' accounts are converted to 'customer' so no
 * data is lost. The users table CHECK constraint is rebuilt to allow
 * only ('customer', 'admin'). store_name / account_status columns and
 * products.seller_id are preserved for data integrity but are no
 * longer used by application code.
 *
 * Idempotent and safe: only rebuilds users when the CHECK still permits
 * seller/super_admin roles. Creates a timestamped backup first.
 */
const runThreeRoleMigration = (dbPath = path.join(__dirname, '..', 'shopeasy.db')) => {
    const db = new Database(dbPath);
    db.pragma('foreign_keys = OFF');

    try {
        const tableInfo = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
        const hasLegacyRoles = tableInfo && tableInfo.sql &&
            /'seller'|'super_admin'/.test(tableInfo.sql);

        if (!hasLegacyRoles) {
            console.log('Three-role migration: users table already restricted. Skipping.');
            return { success: true, skipped: true };
        }

        const backupPath = `${dbPath}.backup-three-roles-${new Date().toISOString().replace(/[:.]/g, '-')}`;
        db.pragma('wal_checkpoint(TRUNCATE)');
        fs.copyFileSync(dbPath, backupPath);
        console.log(`Backup created: ${backupPath}`);

        const existingCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
        const hasAddress = existingCols.includes('address');
        const addressColumn = hasAddress ? 'address TEXT,' : '';
        const addressInsert = hasAddress ? ', address' : '';
        const addressSelect = hasAddress ? ', address' : '';

        db.exec('BEGIN');
        try {
            db.exec(`
                CREATE TABLE users_three_roles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    password TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
                    account_status TEXT NOT NULL DEFAULT 'active' CHECK(account_status IN ('pending', 'active', 'rejected', 'suspended')),
                    store_name TEXT,
                    ${addressColumn}
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                );

                INSERT INTO users_three_roles
                    (id, name, email, password, role, account_status, store_name${addressInsert}, created_at)
                SELECT
                    id, name, email, password,
                    CASE WHEN role IN ('customer', 'admin') THEN role ELSE 'customer' END,
                    CASE WHEN role IN ('customer', 'admin') THEN account_status ELSE 'active' END,
                    store_name${addressSelect}, created_at
                FROM users;

                DROP TABLE users;
                ALTER TABLE users_three_roles RENAME TO users;
            `);

            const fkViolations = db.pragma('foreign_key_check');
            const integrity = db.pragma('integrity_check');
            if (fkViolations.length > 0 || integrity[0].integrity_check !== 'ok') {
                throw new Error('Post-migration integrity check failed.');
            }

            db.exec('COMMIT');
            console.log('Three-role migration completed: legacy seller/super_admin accounts converted to customer.');
            return { success: true, backupPath };
        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }
    } finally {
        db.pragma('foreign_keys = ON');
        db.close();
    }
};

if (require.main === module) {
    try {
        const result = runThreeRoleMigration();
        console.log('Migration result:', result);
    } catch (error) {
        console.error('Three-role migration failed:', error);
        process.exitCode = 1;
    }
}

module.exports = { runThreeRoleMigration };
