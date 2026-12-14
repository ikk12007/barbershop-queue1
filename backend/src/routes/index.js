'use strict';
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../middleware/auth');
const customer = require('../controllers/customer.controller');

const body = { error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later' } };
const base = { standardHeaders: 'draft-7', legacyHeaders: false, message: body };

// Sign-in / sign-up: per IP, strict (brute-force protection).
const authLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 40 });
// Everything else is per ACCOUNT. Customers in one shop share a Wi-Fi IP, so a per-IP cap would starve them,
// and the apps poll every few seconds (about 30-50 requests a minute each).
const userLimiter = rateLimit({ ...base, windowMs: 60 * 1000, limit: 240, keyGenerator: (req) => `u${req.user.id}` });
const publicLimiter = rateLimit({ ...base, windowMs: 60 * 1000, limit: 120 });

router.use('/auth', authLimiter, require('./auth.routes'));
router.get('/haircuts', publicLimiter, customer.listHaircuts); // public catalogue
router.get('/shop-settings', publicLimiter, customer.getShopSettings); // public PromptPay / shop name
router.get('/queue-board', publicLimiter, customer.queueBoard); // public shop TV live queue board

router.use(authenticate, userLimiter);
router.use('/', require('./customer.routes'));
router.use('/barber', require('./barber.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
