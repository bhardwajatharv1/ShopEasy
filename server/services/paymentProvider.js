const crypto = require('node:crypto');

const PLACEHOLDER_KEYS = new Set([
    'rzp_test_replace_me',
    'replace_with_razorpay_test_secret',
    'your_razorpay_key_id',
    'your_razorpay_key_secret'
]);

function getRazorpayCredentials() {
    const keyId = typeof process.env.RAZORPAY_KEY_ID === 'string'
        ? process.env.RAZORPAY_KEY_ID.trim()
        : '';
    const keySecret = typeof process.env.RAZORPAY_KEY_SECRET === 'string'
        ? process.env.RAZORPAY_KEY_SECRET.trim()
        : '';

    return { keyId, keySecret };
}

function isRazorpayConfigured() {
    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keyId || !keySecret) return false;
    if (PLACEHOLDER_KEYS.has(keyId.toLowerCase()) || PLACEHOLDER_KEYS.has(keySecret.toLowerCase())) {
        return false;
    }
    return true;
}

async function createRazorpayOrder({ amountInPaise, currency = 'INR', receipt, notes = {} }) {
    if (!isRazorpayConfigured()) {
        const err = new Error('Razorpay test credentials are not configured on the server.');
        err.statusCode = 503;
        throw err;
    }

    const { keyId, keySecret } = getRazorpayCredentials();
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            amount: amountInPaise,
            currency,
            receipt,
            notes
        })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.id) {
        const err = new Error(
            data?.error?.description || 'Unable to create Razorpay payment order.'
        );
        err.statusCode = 502;
        throw err;
    }

    return data;
}

function verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
    if (
        typeof razorpayOrderId !== 'string' ||
        typeof razorpayPaymentId !== 'string' ||
        typeof razorpaySignature !== 'string' ||
        !razorpayOrderId.trim() ||
        !razorpayPaymentId.trim() ||
        !razorpaySignature.trim()
    ) {
        return false;
    }

    if (!isRazorpayConfigured()) {
        return false;
    }

    const { keySecret } = getRazorpayCredentials();
    const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${razorpayOrderId.trim()}|${razorpayPaymentId.trim()}`)
        .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(razorpaySignature.trim(), 'utf8');

    if (expectedBuf.length !== providedBuf.length) {
        return false;
    }

    return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

module.exports = {
    isRazorpayConfigured,
    getRazorpayCredentials,
    createRazorpayOrder,
    verifyRazorpaySignature
};
