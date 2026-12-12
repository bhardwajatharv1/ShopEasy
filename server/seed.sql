
-- PRODUCT CATEGORIES (5 Categories)
INSERT OR IGNORE INTO categories (name, description)
VALUES
('Electronics', 'Electronic gadgets and accessories'),
('Fashion', 'Clothing, footwear and fashion accessories'),
('Home & Kitchen', 'Products for home and kitchen'),
('Books', 'Educational and general books'),
('Sports', 'Sports and fitness products');

-- SAMPLE PRODUCTS (15 Distinct Products across 5 Categories)
INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Wireless Headphones',
'Comfortable wireless headphones with clear sound.',
1499, 25, 'https://placehold.co/400x300?text=Wireless+Headphones'
FROM categories WHERE name = 'Electronics'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Wireless Headphones');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Smart Watch',
'Smart watch with fitness tracking features.',
2499, 20, 'https://placehold.co/400x300?text=Smart+Watch'
FROM categories WHERE name = 'Electronics'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Smart Watch');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Bluetooth Speaker',
'Compact portable speaker with deep bass and 12-hour battery.',
1299, 18, 'https://placehold.co/400x300?text=Bluetooth+Speaker'
FROM categories WHERE name = 'Electronics'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Bluetooth Speaker');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Casual T-Shirt',
'Comfortable everyday cotton T-shirt.',
599, 40, 'https://placehold.co/400x300?text=Casual+T-Shirt'
FROM categories WHERE name = 'Fashion'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Casual T-Shirt');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Running Shoes',
'Lightweight shoes suitable for daily running.',
1799, 15, 'https://placehold.co/400x300?text=Running+Shoes'
FROM categories WHERE name = 'Fashion'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Running Shoes');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Classic Denim Jacket',
'Versatile medium-wash denim jacket for all-season layering.',
2199, 12, 'https://placehold.co/400x300?text=Denim+Jacket'
FROM categories WHERE name = 'Fashion'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Classic Denim Jacket');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Coffee Mug',
'Ceramic coffee mug for everyday use.',
299, 50, 'https://placehold.co/400x300?text=Coffee+Mug'
FROM categories WHERE name = 'Home & Kitchen'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Coffee Mug');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Stainless Steel Kettle',
'Fast-boil 1.5L electric kettle with auto shut-off safety.',
1199, 22, 'https://placehold.co/400x300?text=Electric+Kettle'
FROM categories WHERE name = 'Home & Kitchen'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Stainless Steel Kettle');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Non-Stick Frying Pan',
'Durable 24cm induction-ready non-stick skillet.',
899, 28, 'https://placehold.co/400x300?text=Frying+Pan'
FROM categories WHERE name = 'Home & Kitchen'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Non-Stick Frying Pan');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Programming Basics',
'A beginner-friendly programming book.',
499, 30, 'https://placehold.co/400x300?text=Programming+Basics'
FROM categories WHERE name = 'Books'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Programming Basics');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Clean JavaScript Guide',
'Practical handbook on modern JavaScript patterns and debugging.',
699, 24, 'https://placehold.co/400x300?text=JavaScript+Guide'
FROM categories WHERE name = 'Books'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Clean JavaScript Guide');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Database Design Essentials',
'Clear introduction to relational modeling and SQLite queries.',
649, 19, 'https://placehold.co/400x300?text=Database+Essentials'
FROM categories WHERE name = 'Books'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Database Design Essentials');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Football',
'A durable football for recreational play.',
799, 18, 'https://placehold.co/400x300?text=Football'
FROM categories WHERE name = 'Sports'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Football');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Yoga Mat',
'Non-slip 6mm cushioned exercise mat with carry strap.',
849, 35, 'https://placehold.co/400x300?text=Yoga+Mat'
FROM categories WHERE name = 'Sports'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Yoga Mat');

INSERT INTO products (category_id, name, description, price, stock, image)
SELECT id, 'Badminton Racket Set',
'Lightweight alloy twin-racket set with nylon shuttlecocks.',
1399, 14, 'https://placehold.co/400x300?text=Badminton+Set'
FROM categories WHERE name = 'Sports'
AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'Badminton Racket Set');
