const express = require('express');
const protect = require('../middleware/auth');
const { getQr, generateQr } = require('../controllers/qrController');

const router = express.Router();
router.use(protect);
router.get('/', getQr);
router.post('/generate', generateQr);

module.exports = router;
