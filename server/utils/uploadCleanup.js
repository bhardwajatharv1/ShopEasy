const fs = require('node:fs');
const path = require('node:path');
const { UPLOADS_ROOT } = require('../middleware/upload');

function isLocalUploadPath(mediaUrl) {
    return (
        typeof mediaUrl === 'string' &&
        (
            mediaUrl.startsWith('/uploads/products/') ||
            mediaUrl.startsWith('/uploads/categories/')
        ) &&
        !mediaUrl.includes('..')
    );
}

function isImageStillReferenced(db, mediaUrl) {
    if (!mediaUrl) return false;

    const productCols = db.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
    const hasGallery =
        productCols.includes('image_2') &&
        productCols.includes('image_3') &&
        productCols.includes('image_4');
    const hasVideo = productCols.includes('video_url');

    const conditions = ['image = ?'];
    const params = [mediaUrl];
    if (hasGallery) {
        conditions.push('image_2 = ?', 'image_3 = ?', 'image_4 = ?');
        params.push(mediaUrl, mediaUrl, mediaUrl);
    }
    if (hasVideo) {
        conditions.push('video_url = ?');
        params.push(mediaUrl);
    }

    const productMatch = db.prepare(`
        SELECT 1 FROM products
        WHERE ${conditions.join(' OR ')}
        LIMIT 1
    `).get(...params);

    if (productMatch) return true;

    const categoryCols = db.prepare('PRAGMA table_info(categories)').all().map((c) => c.name);
    if (categoryCols.includes('image')) {
        const categoryMatch = db.prepare('SELECT 1 FROM categories WHERE image = ? LIMIT 1').get(mediaUrl);
        if (categoryMatch) return true;
    }

    return false;
}

function safeRemoveUploadedFile(db, imageUrl) {
    if (!isLocalUploadPath(imageUrl)) return false;

    try {
        if (isImageStillReferenced(db, imageUrl)) {
            return false;
        }

        const relativePart = imageUrl.replace(/^\/uploads\//, '');
        const resolvedPath = path.resolve(UPLOADS_ROOT, relativePart);

        if (!resolvedPath.startsWith(UPLOADS_ROOT + path.sep)) {
            return false;
        }

        if (fs.existsSync(resolvedPath)) {
            fs.unlinkSync(resolvedPath);
            return true;
        }
    } catch (error) {
        console.error('Upload cleanup warning:', error.message);
    }

    return false;
}

module.exports = {
    isLocalUploadPath,
    safeRemoveUploadedFile
};
