const express = require('express');
const protect = require('../middleware/auth');
const validateObjectId = require('../middleware/validateObjectId');
const validateBody = require('../middleware/validateBody');
const { getCategories, getCategory, createCategory, updateCategory, deleteCategory } = require('../controllers/categoryController');

const router = express.Router();
router.use(protect);
router.get('/', getCategories);
router.post('/', validateBody, createCategory);
router.get('/:categoryId', validateObjectId, getCategory);
router.put('/:categoryId', validateObjectId, validateBody, updateCategory);
router.delete('/:categoryId', validateObjectId, deleteCategory);

module.exports = router;
