const express = require('express');
const protect = require('../middleware/auth');
const validateBody = require('../middleware/validateBody');
const { loginRateLimiter } = require('../middleware/rateLimit');
const { login, me, logout } = require('../controllers/authController');

const router = express.Router();
router.post('/login', loginRateLimiter(), validateBody, login);
router.post('/logout', protect, logout);
router.get('/me', protect, me);

module.exports = router;
