const express = require('express');
const protect = require('../middleware/auth');
const uploadImage = require('../middleware/uploadImage');
const validateBody = require('../middleware/validateBody');
const {
  getPublicRestaurant,
  getSettings,
  updateSettings,
  updateLogo,
  deleteLogo,
} = require('../controllers/restaurantController');

const router = express.Router();
router.get('/', getPublicRestaurant);
router.get('/settings', protect, getSettings);
router.put('/settings', protect, validateBody, updateSettings);
router.put('/logo', protect, uploadImage, updateLogo);
router.delete('/logo', protect, deleteLogo);

module.exports = router;
