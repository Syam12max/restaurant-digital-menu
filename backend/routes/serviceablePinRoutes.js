const express = require('express');
const protect = require('../middleware/auth');
const { pinLookupRateLimiter } = require('../middleware/rateLimit');
const validateObjectId = require('../middleware/validateObjectId');
const { lookupPin, listPins, createPin, updatePin } = require('../controllers/serviceablePinController');

const router = express.Router();
router.get('/lookup/:pinCode', pinLookupRateLimiter(), lookupPin);
router.get('/', protect, listPins);
router.post('/', protect, createPin);
router.patch('/:pinId', protect, validateObjectId, updatePin);

module.exports = router;
