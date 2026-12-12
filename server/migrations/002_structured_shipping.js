const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const SHIPPING_COLUMNS = [
    'shipping_name',
    'shipping_phone',
    'shipping_street',
    'shipping_city',
    'shipping_state',
    'shipping_pincode'
];

function getColumnNames(db, tableName) {
    return db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
}

function runShippingMigration(targetDbPath, options = {}) {
    const { createBackup = true } = options;

    if (!fs.existsSync(targetDbPath)) {
        throw new Error(`Database file not found: ${targetDbPath}`);
    }

    let backupPath = null;
    if (createBackup) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `${targetDbPath}.backup-shipping-${timestamp}`;
        fs.copyFileSync(targetDbPath, backupPath);
    }

    const db = new Database(targetDbPath);

    try {
        db.pragma('foreign_keys = ON');
        const addedColumns = [];

        const tablesToUpdate = ['orders', 'payments'];
        for (const table of tablesToUpdate) {
            const exists = db
                .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
                .get(table);
            if (!exists) continue;

            const existingCols = getColumnNames(db, table);
            for (const col of SHIPPING_COLUMNS) {
                if (!existingCols.includes(col)) {
                    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} TEXT;`);
                    addedColumns.push(`${table}.${col}`);
                }
            }
        }

        const integrity = db.pragma('integrity_check');
        const fkCheck = db.pragma('foreign_key_check');

        if (!integrity[0] || integrity[0].integrity_check !== 'ok') {
            throw new Error('Database integrity_check failed after shipping migration.');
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
    const result = runShippingMigration(dbPath, { createBackup: true });
    console.log('Migration 002 completed successfully:', result);
}

module.exports = { runShippingMigration };
