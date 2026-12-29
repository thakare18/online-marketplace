const express = require('express');
const multer = require('multer');
const productController = require('../controllers/product.controller');
const createAuthMiddleware = require('../middleware/auth.middleware');
const { createProductValidators, updateStockValidators } = require('../validators/product.validator');

const jwt = require('jsonwebtoken');
const router = express.Router();
const authorizeSeller = createAuthMiddleware(['seller', 'admin']);

function authorizeStock(req, res, next) {
    const bearer = req.headers.authorization?.split(' ')[1];
    if (bearer) {
        try {
            const claims = jwt.verify(bearer, process.env.JWT_SECRET);
            if (claims.scope === 'order:stock' && claims.productId === req.params.id &&
                claims.action === req.body.action && ['increment', 'decrement'].includes(claims.action)) {
                return next();
            }
        } catch { /* Standard middleware handles invalid credentials below. */ }
    }
    return authorizeSeller(req, res, next);
}

const upload = multer({ storage: multer.memoryStorage(),limits:{files:5,fileSize:5*1024*1024} });

// ─── Public Routes ────────────────────────────────────────────────────────────

// GET /api/products
if(process.env.LOCAL_PRODUCT_MEDIA) router.use('/media',express.static(process.env.LOCAL_PRODUCT_MEDIA,{index:false}));
router.get('/', productController.getProducts);

// GET /api/products/seller - MUST be before /:id to avoid route conflict
router.get('/categories', async (req,res,next)=>{try{const categories=await require('../models/product.model').distinct('category');res.json({categories:categories.filter(Boolean).sort()})}catch(e){next(e)}});
router.get('/seller', createAuthMiddleware(['seller', 'admin']), productController.getProductsBySeller);

// GET /api/products/:id
router.get('/:id', productController.getProductById);

// ─── Seller / Admin Routes ────────────────────────────────────────────────────

// POST /api/products
router.post(
    '/',
    createAuthMiddleware(['admin', 'seller']),
    upload.array('images', 5),
    createProductValidators,
    productController.createProduct
);

// PATCH /api/products/:id - seller can update their own; admin can update any
router.patch(
    '/:id',
    createAuthMiddleware(['seller', 'admin']),
    productController.updateProduct
);

// DELETE /api/products/:id - seller can delete their own; admin can delete any
router.delete(
    '/:id',
    createAuthMiddleware(['seller', 'admin']),
    productController.deleteProduct
);

// PATCH /api/products/:id/stock - stock management (seller owns product, or admin)
router.patch(
    '/:id/stock',
    authorizeStock,
    updateStockValidators,
    productController.updateStock
);

module.exports = router;