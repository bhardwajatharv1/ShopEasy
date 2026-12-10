
const fs = require('fs');
const path = require('path');
const db = require('./db');

try {
    const seedPath = path.join(__dirname, 'seed.sql');
    const seedData = fs.readFileSync(seedPath, 'utf8');

    db.exec(seedData);

    console.log('\nSample data inserted successfully!');

    const categories = db.prepare(
        'SELECT * FROM categories'
    ).all();

    const products = db.prepare(`
        SELECT products.name, products.price, products.stock,
               categories.name AS category
        FROM products
        JOIN categories ON products.category_id = categories.id
    `).all();

    console.log('\nCategories:', categories.length);
    console.table(categories);

    console.log('\nProducts:', products.length);
    console.table(products);

} catch (error) {
    console.error('Error inserting sample data:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
