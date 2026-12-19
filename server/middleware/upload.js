const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const DEFAULT_VIDEO_MAX_MB = 30;
const parsedVideoMaxMb = Number(process.env.PRODUCT_VIDEO_MAX_SIZE_MB);
const MAX_VIDEO_FILE_SIZE_MB =
    Number.isFinite(parsedVideoMaxMb) && parsedVideoMaxMb > 0
        ? parsedVideoMaxMb
        : DEFAULT_VIDEO_MAX_MB;
const MAX_VIDEO_FILE_SIZE_BYTES = Math.round(MAX_VIDEO_FILE_SIZE_MB * 1024 * 1024);

const ALLOWED_MIME_TO_EXT = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
};
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_VIDEO_MIME_TO_EXT = {
    'video/mp4': '.mp4'
};
const ALLOWED_VIDEO_EXTENSIONS = new Set(['.mp4']);

const UPLOADS_ROOT = path.resolve(__dirname, '../../public/uploads');
const PRODUCT_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'products');
const PRODUCT_VIDEO_UPLOADS_DIR = path.join(PRODUCT_UPLOADS_DIR, 'videos');
const CATEGORY_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'categories');

fs.mkdirSync(PRODUCT_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(PRODUCT_VIDEO_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(CATEGORY_UPLOADS_DIR, { recursive: true });

function createStorage(targetDir, mimeToExtMap = ALLOWED_MIME_TO_EXT, fallbackExt = '.jpg') {
    return multer.diskStorage({
        destination(req, file, cb) {
            fs.mkdirSync(targetDir, { recursive: true });
            cb(null, targetDir);
        },
        filename(req, file, cb) {
            const safeExt = mimeToExtMap[file.mimetype] || fallbackExt;
            cb(null, `${crypto.randomUUID()}${safeExt}`);
        }
    });
}

function imageFileFilter(req, file, cb) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const mimeOk = Object.prototype.hasOwnProperty.call(ALLOWED_MIME_TO_EXT, file.mimetype);
    const extOk = ALLOWED_EXTENSIONS.has(ext);

    if (!mimeOk || !extOk) {
        const err = new Error('Only JPG, JPEG, PNG, and WebP image files are allowed.');
        err.statusCode = 400;
        return cb(err, false);
    }

    return cb(null, true);
}

function videoFileFilter(req, file, cb) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const mimeOk = Object.prototype.hasOwnProperty.call(ALLOWED_VIDEO_MIME_TO_EXT, file.mimetype);
    const extOk = ALLOWED_VIDEO_EXTENSIONS.has(ext);

    if (!mimeOk || !extOk) {
        const err = new Error('Only MP4 video files (.mp4, video/mp4) are allowed.');
        err.statusCode = 400;
        return cb(err, false);
    }

    return cb(null, true);
}

const productUpload = multer({
    storage: createStorage(PRODUCT_UPLOADS_DIR),
    fileFilter: imageFileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
        files: 4
    }
});

const productVideoUpload = multer({
    storage: createStorage(PRODUCT_VIDEO_UPLOADS_DIR, ALLOWED_VIDEO_MIME_TO_EXT, '.mp4'),
    fileFilter: videoFileFilter,
    limits: {
        fileSize: MAX_VIDEO_FILE_SIZE_BYTES,
        files: 1
    }
});

const categoryUpload = multer({
    storage: createStorage(CATEGORY_UPLOADS_DIR),
    fileFilter: imageFileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
        files: 1
    }
});

function handleUploadError(err, res) {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
                success: false,
                message: 'Each image must be 5 MB or smaller.'
            });
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({
                success: false,
                message: 'Too many images uploaded. Maximum 4 images per product and 1 image per category.'
            });
        }
        return res.status(400).json({
            success: false,
            message: 'Invalid file upload request.'
        });
    }

    return res.status(err.statusCode || 400).json({
        success: false,
        message: err.message || 'Unable to process image upload.'
    });
}

function handleVideoUploadError(err, res) {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
                success: false,
                message: `Product video must be ${MAX_VIDEO_FILE_SIZE_MB} MB or smaller.`
            });
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            return res.status(400).json({
                success: false,
                message: 'Only 1 MP4 demonstration video can be uploaded at a time.'
            });
        }
        return res.status(400).json({
            success: false,
            message: 'Invalid video upload request.'
        });
    }

    return res.status(err.statusCode || 400).json({
        success: false,
        message: err.message || 'Unable to process video upload.'
    });
}

function uploadProductImagesMiddleware(req, res, next) {
    productUpload.array('images', 4)(req, res, (err) => {
        if (err) return handleUploadError(err, res);
        next();
    });
}

function uploadProductVideoMiddleware(req, res, next) {
    productVideoUpload.single('video')(req, res, (err) => {
        if (err) return handleVideoUploadError(err, res);
        next();
    });
}

function uploadCategoryImageMiddleware(req, res, next) {
    categoryUpload.single('image')(req, res, (err) => {
        if (err) return handleUploadError(err, res);
        next();
    });
}

module.exports = {
    UPLOADS_ROOT,
    PRODUCT_UPLOADS_DIR,
    PRODUCT_VIDEO_UPLOADS_DIR,
    CATEGORY_UPLOADS_DIR,
    MAX_FILE_SIZE_BYTES,
    MAX_VIDEO_FILE_SIZE_MB,
    MAX_VIDEO_FILE_SIZE_BYTES,
    uploadProductImagesMiddleware,
    uploadProductVideoMiddleware,
    uploadCategoryImageMiddleware
};
