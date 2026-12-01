const Category = require('../models/Category');
const Food = require('../models/Food');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');

function validateDisplayOrder(value) {
  if ((typeof value !== 'string' && typeof value !== 'number') ||
      (typeof value === 'string' && !value.trim())) {
    throw new AppError('Display order must be a non-negative integer', 400);
  }
  const displayOrder = Number(value);
  if (!Number.isInteger(displayOrder) || displayOrder < 0) {
    throw new AppError('Display order must be a non-negative integer', 400);
  }
  return displayOrder;
}

async function getCategories(req, res, next) {
  try {
    const categories = await Category.find({ restaurantId: req.admin.restaurantId }).sort({ displayOrder: 1, name: 1 });
    return success(res, 200, 'Categories retrieved', { categories });
  } catch (error) {
    next(error);
  }
}

async function getCategory(req, res, next) {
  try {
    const category = await Category.findOne({ _id: req.params.categoryId, restaurantId: req.admin.restaurantId });
    if (!category) throw new AppError('Category not found', 404);
    return success(res, 200, 'Category retrieved', { category });
  } catch (error) {
    next(error);
  }
}

const DUPLICATE_CATEGORY_MESSAGE = 'A category with that name already exists';

async function findDuplicateCategory(restaurantId, name, excludeId) {
  const pattern = `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
  const filter = {
    restaurantId,
    name: { $regex: pattern, $options: 'i' },
  };
  if (excludeId) filter._id = { $ne: excludeId };
  return Category.findOne(filter);
}

async function createCategory(req, res, next) {
  try {
    const { name, displayOrder = 0 } = req.body;
    if (typeof name !== 'string' || !name.trim()) throw new AppError('Category name is required', 400);
    const parsedDisplayOrder = validateDisplayOrder(displayOrder);

    const duplicate = await findDuplicateCategory(req.admin.restaurantId, name.trim());
    if (duplicate) throw new AppError(DUPLICATE_CATEGORY_MESSAGE, 409);

    const category = await Category.create({
      name: name.trim(),
      displayOrder: parsedDisplayOrder,
      restaurantId: req.admin.restaurantId,
    });
    return success(res, 201, 'Category created', { category });
  } catch (error) {
    next(error);
  }
}

async function updateCategory(req, res, next) {
  try {
    const category = await Category.findOne({ _id: req.params.categoryId, restaurantId: req.admin.restaurantId });
    if (!category) throw new AppError('Category not found', 404);

    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim()) throw new AppError('Category name is required', 400);
      const trimmedName = req.body.name.trim();
      const duplicate = await findDuplicateCategory(req.admin.restaurantId, trimmedName, category._id);
      if (duplicate) throw new AppError(DUPLICATE_CATEGORY_MESSAGE, 409);
      category.name = trimmedName;
    }
    if (req.body.displayOrder !== undefined) {
      category.displayOrder = validateDisplayOrder(req.body.displayOrder);
    }
    await category.save();
    return success(res, 200, 'Category updated', { category });
  } catch (error) {
    next(error);
  }
}

async function deleteCategory(req, res, next) {
  try {
    const category = await Category.findOne({ _id: req.params.categoryId, restaurantId: req.admin.restaurantId });
    if (!category) throw new AppError('Category not found', 404);

    const foodCount = await Food.countDocuments({ categoryId: category._id, restaurantId: req.admin.restaurantId });
    if (foodCount > 0) {
      throw new AppError('Category cannot be deleted while foods are assigned to it', 409);
    }

    await category.deleteOne();
    return success(res, 200, 'Category deleted', {});
  } catch (error) {
    next(error);
  }
}

module.exports = { getCategories, getCategory, createCategory, updateCategory, deleteCategory, findDuplicateCategory };
