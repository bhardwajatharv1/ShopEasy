
const db = require('./db');
const bcrypt = require('bcryptjs');
const readline = require('readline');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

rl.question('Enter a new admin password: ', async (password) => {
    try {
        if (password.length < 8) {
            console.log('Password must be at least 8 characters.');
            return;
        }

        const existing = db.prepare(
            'SELECT id FROM users WHERE email = ?'
        ).get('atharv.admin@example.com');

        if (existing) {
            console.log('Admin account already exists. No changes made.');
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = db.prepare(`
            INSERT INTO users (name, email, password, role)
            VALUES (?, ?, ?, ?)
        `).run(
            'Atharv Admin',
            'atharv.admin@example.com',
            hashedPassword,
            'admin'
        );

        console.log('Admin account created successfully!');
        console.log('Admin ID:', result.lastInsertRowid);
        console.log('Email: atharv.admin@example.com');
        console.log('Role: admin');

    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        db.close();
        rl.close();
    }
});
