require('dotenv').config();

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
        const defaultName = (process.env.SUPER_ADMIN_NAME || '').trim();
        const defaultEmail = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();

        const nameInput = defaultName || (await askQuestion('Super Admin name: ')).trim();
        const emailInput = defaultEmail || (await askQuestion('Super Admin email: ')).trim().toLowerCase();
        const password = await askQuestion('Super Admin password (min 10 chars): ', true);

        if (nameInput.length < 2 || nameInput.length > 80) {
            console.log('Name must be between 2 and 80 characters.');
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput)) {
            console.log('Please enter a valid email address.');
            return;
        }

        if (password.length < 10) {
            console.log('Super Admin password must be at least 10 characters.');
            return;
        }

        const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(emailInput);
        if (existing) {
            console.log('An account with this email already exists. No changes made.');
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = db.prepare(`
            INSERT INTO users (name, email, password, role, account_status)
            VALUES (?, ?, ?, 'super_admin', 'active')
        `).run(nameInput, emailInput, hashedPassword);

        console.log('Super Admin account created successfully!');
        console.log('Super Admin ID:', result.lastInsertRowid);
        console.log('Email:', emailInput);
        console.log('Role: super_admin');
    } catch (error) {
        console.error('Error:', error.message);
    } finally {
        db.close();
        rl.close();
    }
})();
