const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

function getColumnNames(db, tableName) {
    return db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
}

function runTopSellingMigration(targetDbPath, options = {}) {
    const { createBackup = true } = options;

    if (!fs.existsSync(targetDbPath)) {
        throw new Error(`Database file not found: ${targetDbPath}`);
    }

    let backupPath = null;
    if (createBackup) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `${targetDbPath}.backup-top-selling-${timestamp}`;
        fs.copyFileSync(targetDbPath, backupPath);
    }

    const db = new Database(targetDbPath);

    try {
        db.pragma('foreign_keys = ON');
        const addedColumns = [];

        const productCols = getColumnNames(db, 'products');
        if (!productCols.includes('is_top_selling')) {
            db.exec('ALTER TABLE products ADD COLUMN is_top_selling INTEGER NOT NULL DEFAULT 0;');
            addedColumns.push('products.is_top_selling');
        }
        if (!productCols.includes('top_selling_order')) {
            db.exec('ALTER TABLE products ADD COLUMN top_selling_order INTEGER;');
            addedColumns.push('products.top_selling_order');
        }

        const integrity = db.pragma('integrity_check');
        const fkCheck = db.pragma('foreign_key_check');

        if (!integrity[0] || integrity[0].integrity_check !== 'ok') {
            throw new Error('Database integrity_check failed after top-selling migration.');
        }
        if (fkCheck.length > 0) {
            throw new Error(`Database foreign_key_check found violations: ${JSON.stringify(fkCheck)}`);
        }

        return {
            success: true,
            backupPath,
            addedColumns
        };
    } finally {
        db.close();
    }
}

if (require.main === module) {
    const dbPath = process.env.DB_PATH || path.join(__dirname, '../shopeasy.db');
    const result = runTopSellingMigration(dbPath, { createBackup: true });
    console.log('Migration 006 completed successfully:', result);
}

module.exports = { runTopSellingMigration };
