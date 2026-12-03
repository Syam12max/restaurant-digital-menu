const express = require('express');
const protect = require('../middleware/auth');
const requireAllowedOrigin = require('../middleware/requireAllowedOrigin');
const { orderCreationRateLimiter, trackingRateLimiter } = require('../middleware/rateLimit');
const {
  placeOrder, publicTrackOrder, listOrders, getOrder, advanceOrderStatus,
} = require('../controllers/orderController');

const router = express.Router();
router.post('/', requireAllowedOrigin, orderCreationRateLimiter(), placeOrder);
router.post('/track', requireAllowedOrigin, trackingRateLimiter(), publicTrackOrder);
router.get('/', protect, listOrders);
router.get('/:orderId', protect, getOrder);
router.patch('/:orderId/status', protect, advanceOrderStatus);

module.exports = router;
