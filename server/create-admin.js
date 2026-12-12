
const db = require('./db');
const bcrypt = require('bcryptjs');
const readline = require('readline');
const { Writable } = require('stream');

let muted = false;
const mutableStdout = new Writable({
    write(chunk, encoding, callback) {
        if (!muted) {
            process.stdout.write(chunk, encoding);
        }
        callback();
    }
});

const rl = readline.createInterface({
    input: process.stdin,
    output: mutableStdout,
    terminal: Boolean(process.stdin.isTTY)
});

function askQuestion(promptText, hideInput = false) {
    return new Promise((resolve) => {
        if (hideInput) {
            process.stdout.write(promptText);
            muted = true;
            rl.question('', (answer) => {
                muted = false;
                process.stdout.write('\n');
                resolve(answer);
            });
        } else {
            rl.question(promptText, resolve);
        }
    });
}

(async () => {
    try {
        const nameInput = (await askQuestion('Admin name (default: Atharv Admin): ')).trim();
        const emailInput = (await askQuestion('Admin email (default: atharv.admin@example.com): ')).trim().toLowerCase();
        const password = await askQuestion('Enter a new admin password (min 8 chars): ', true);

        const adminName = nameInput || 'Atharv Admin';
        const adminEmail = emailInput || 'atharv.admin@example.com';

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
            console.log('Please enter a valid email address.');
            return;
        }

        if (password.length < 8) {
            console.log('Password must be at least 8 characters.');
            return;
        }

        const existing = db.prepare(
            'SELECT id FROM users WHERE email = ?'
        ).get(adminEmail);

        if (existing) {
            console.log('Admin account already exists. No changes made.');
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = db.prepare(`
            INSERT INTO users (name, email, password, role)
            VALUES (?, ?, ?, ?)
        `).run(
            adminName,
            adminEmail,
            hashedPassword,
            'admin'
        );

        console.log('Admin account created successfully!');
        console.log('Admin ID:', result.lastInsertRowid);
        console.log('Email:', adminEmail);
        console.log('Role: admin');
    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        db.close();
        rl.close();
    }
})();
