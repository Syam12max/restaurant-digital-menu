const express = require('express');
const protect = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');
const uploadImage = require('../middleware/uploadImage');
const validateBody = require('../middleware/validateBody');
const { getFoods, getFood, createFood, updateFood, updateAvailability, deleteFood, deleteFoodImage } = require('../controllers/foodController');

const router = express.Router();
router.use(protect);
router.get('/', getFoods);
router.post('/', uploadImage, validateBody, createFood);
router.get('/:foodId', validateObjectId, getFood);
router.put('/:foodId', validateObjectId, uploadImage, validateBody, updateFood);
router.patch('/:foodId/availability', validateObjectId, validateBody, updateAvailability);
router.delete('/:foodId/image', validateObjectId, deleteFoodImage);
router.delete('/:foodId', validateObjectId, deleteFood);

module.exports = router;
