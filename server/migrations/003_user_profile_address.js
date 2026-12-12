const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

function runProfileAddressMigration(targetDbPath, options = {}) {
    const { createBackup = true } = options;

    if (!fs.existsSync(targetDbPath)) {
        throw new Error(`Database file not found: ${targetDbPath}`);
    }

    let backupPath = null;
    if (createBackup) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupPath = `${targetDbPath}.backup-profile-${timestamp}`;
        fs.copyFileSync(targetDbPath, backupPath);
    }

    const db = new Database(targetDbPath);

    try {
        db.pragma('foreign_keys = ON');
        const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
        let added = false;

        if (!cols.includes('address')) {
            db.exec('ALTER TABLE users ADD COLUMN address TEXT;');
            added = true;
        }

        const integrity = db.pragma('integrity_check');
        const fkCheck = db.pragma('foreign_key_check');

        if (!integrity[0] || integrity[0].integrity_check !== 'ok') {
            throw new Error('Database integrity_check failed after profile migration.');
        }
        if (fkCheck.length > 0) {
            throw new Error(`Database foreign_key_check found violations: ${JSON.stringify(fkCheck)}`);
        }

        return { success: true, backupPath, addedAddressColumn: added };
    } finally {
        db.close();
    }
}

if (require.main === module) {
    const dbPath = process.env.DB_PATH || path.join(__dirname, '../shopeasy.db');
    const result = runProfileAddressMigration(dbPath, { createBackup: true });
    console.log('Migration 003 completed successfully:', result);
}

module.exports = { runProfileAddressMigration };
