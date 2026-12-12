function normalizeIndianPhone(rawPhone) {
    if (typeof rawPhone !== 'string') return null;
    const compact = rawPhone.trim().replace(/[\s\-()]/g, '');
    const match = compact.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
    return match ? match[1] : null;
}

function validateShippingFields(body = {}) {
    const {
        shipping_name,
        shipping_phone,
        shipping_street,
        shipping_city,
        shipping_state,
        shipping_pincode
    } = body;

    if (typeof shipping_name !== 'string' || shipping_name.trim().length < 2 || shipping_name.trim().length > 80) {
        return { valid: false, message: 'Full name must be between 2 and 80 characters.' };
    }

    const normalizedPhone = normalizeIndianPhone(shipping_phone);
    if (!normalizedPhone) {
        return { valid: false, message: 'Please enter a valid 10-digit Indian mobile number (starting with 6-9).' };
    }

    if (typeof shipping_street !== 'string' || shipping_street.trim().length < 5 || shipping_street.trim().length > 200) {
        return { valid: false, message: 'Street address must be between 5 and 200 characters.' };
    }

    if (typeof shipping_city !== 'string' || shipping_city.trim().length < 2 || shipping_city.trim().length > 80) {
        return { valid: false, message: 'City must be between 2 and 80 characters.' };
    }

    if (typeof shipping_state !== 'string' || shipping_state.trim().length < 2 || shipping_state.trim().length > 80) {
        return { valid: false, message: 'State must be between 2 and 80 characters.' };
    }

    const cleanPincode = typeof shipping_pincode === 'string' ? shipping_pincode.trim() : '';
    if (!/^[1-9]\d{5}$/.test(cleanPincode)) {
        return { valid: false, message: 'Please enter a valid 6-digit Indian PIN code.' };
    }

    const cleanName = shipping_name.trim();
    const cleanStreet = shipping_street.trim();
    const cleanCity = shipping_city.trim();
    const cleanState = shipping_state.trim();

    const formattedAddress = `${cleanName}, +91-${normalizedPhone} — ${cleanStreet}, ${cleanCity}, ${cleanState} - ${cleanPincode}`;

    return {
        valid: true,
        data: {
            shipping_name: cleanName,
            shipping_phone: normalizedPhone,
            shipping_street: cleanStreet,
            shipping_city: cleanCity,
            shipping_state: cleanState,
            shipping_pincode: cleanPincode,
            shipping_address: formattedAddress
        }
    };
}

module.exports = {
    normalizeIndianPhone,
    validateShippingFields
};
