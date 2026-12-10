
-- PRODUCT CATEGORIES
INSERT OR IGNORE INTO categories (name, description)
VALUES
('Electronics', 'Electronic gadgets and accessories'),
('Fashion', 'Clothing, footwear and fashion accessories'),
('Home & Kitchen', 'Products for home and kitchen'),
('Books', 'Educational and general books'),
('Sports', 'Sports and fitness products');

-- SAMPLE PRODUCTS
INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Wireless Headphones',
'Comfortable wireless headphones with clear sound.',
1499, 25, 'https://placehold.co/400x300?text=Headphones'
FROM categories WHERE name = 'Electronics'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Wireless Headphones'
);

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Smart Watch',
'Smart watch with fitness tracking features.',
2499, 20, 'https://placehold.co/400x300?text=Smart+Watch'
FROM categories WHERE name = 'Electronics'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Smart Watch'
);

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Casual T-Shirt',
'Comfortable everyday cotton T-shirt.',
599, 40, 'https://placehold.co/400x300?text=T-Shirt'
FROM categories WHERE name = 'Fashion'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Casual T-Shirt'
);

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Running Shoes',
'Lightweight shoes suitable for daily running.',
1799, 15, 'https://placehold.co/400x300?text=Running+Shoes'
FROM categories WHERE name = 'Fashion'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Running Shoes'
);

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Coffee Mug',
'Ceramic coffee mug for everyday use.',
299, 50, 'https://placehold.co/400x300?text=Coffee+Mug'
FROM categories WHERE name = 'Home & Kitchen'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Coffee Mug'
);

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Programming Basics',
'A beginner-friendly programming book.',
499, 30, 'https://placehold.co/400x300?text=Programming+Book'
FROM categories WHERE name = 'Books'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Programming Basics'
);

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Football',
'A durable football for recreational play.',
799, 18, 'https://placehold.co/400x300?text=Football'
FROM categories WHERE name = 'Sports'
AND NOT EXISTS (
    SELECT 1 FROM products WHERE name = 'Football'
);
