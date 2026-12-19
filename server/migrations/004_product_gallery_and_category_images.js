const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function getColumnNames(db, tableName) {
    return db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
}

function runGalleryAndCategoryImageMigration(targetDbPath, options = {}) {
    const { createBackup = true } = options;

    if (!fs.existsSync(targetDbPath)) {
        throw new Error(`Database file not found: ${targetDbPath}`);
    }

    let backupPath = null;
    if (createBackup) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `${targetDbPath}.backup-gallery-${timestamp}`;
        fs.copyFileSync(targetDbPath, backupPath);
    }

    const db = new Database(targetDbPath);

    try {
        db.pragma('foreign_keys = ON');
        const addedColumns = [];

        const productCols = getColumnNames(db, 'products');
        for (const col of ['image_2', 'image_3', 'image_4']) {
            if (!productCols.includes(col)) {
                db.exec(`ALTER TABLE products ADD COLUMN ${col} TEXT;`);
                addedColumns.push(`products.${col}`);
            }
        }

        const categoryCols = getColumnNames(db, 'categories');
        if (!categoryCols.includes('image')) {
            db.exec('ALTER TABLE categories ADD COLUMN image TEXT;');
            addedColumns.push('categories.image');
        }

        const integrity = db.pragma('integrity_check');
        const fkCheck = db.pragma('foreign_key_check');

        if (!integrity[0] || integrity[0].integrity_check !== 'ok') {
            throw new Error('Database integrity_check failed after gallery/category image migration.');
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
    const result = runGalleryAndCategoryImageMigration(dbPath, { createBackup: true });
    console.log('Migration 004 completed successfully:', result);
}

module.exports = { runGalleryAndCategoryImageMigration };
