
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'shopeasy.db'));

db.pragma('foreign_keys = ON');

console.log('Connected to ShopEasy SQLite database.');

module.exports = db;
