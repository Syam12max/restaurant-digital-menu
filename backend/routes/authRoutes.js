const express = require('express');
const protect = require('../middleware/auth');
const { login, me, logout } = require('../controllers/authController');
const validateBody = require('../middleware/validateBody');

const router = express.Router();
router.post('/login', validateBody, login);
router.post('/logout', protect, logout);
router.get('/me', protect, me);

module.exports = router;
