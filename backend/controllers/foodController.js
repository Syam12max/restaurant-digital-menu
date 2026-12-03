const mongoose = require('mongoose');
const Food = require('../models/Food');
const Category = require('../models/Category');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const { parsePrice, parseBoolean, escapeRegex } = require('../utils/validation');
const { uploadImage, deleteImage } = require('../utils/imageStorage');
const { orderingVersionFilter } = require('../utils/orderingVersion');

async function validateCategory(categoryId, restaurantId) {
  if (!mongoose.Types.ObjectId.isValid(categoryId)) {
    throw new AppError('A valid category ID is required', 400);
  }
  const category = await Category.findOne({ _id: categoryId, restaurantId });
  if (!category) throw new AppError('Category not found for this restaurant', 404);
  return category;
}

async function getFoods(req, res, next) {
  try {
    const filter = { restaurantId: req.admin.restaurantId };
    if (req.query.categoryId) filter.categoryId = req.query.categoryId;
    if (req.query.isAvailable !== undefined) filter.isAvailable = parseBoolean(req.query.isAvailable, 'isAvailable');
    if (req.query.search !== undefined) {
      if (typeof req.query.search !== 'string') throw new AppError('Search must be text', 400);
      filter.name = { $regex: escapeRegex(req.query.search.trim()), $options: 'i' };
    }

    const foods = await Food.find(filter).populate('categoryId', 'name').sort({ name: 1 });
    return success(res, 200, 'Foods retrieved', { foods });
  } catch (error) {
    next(error);
  }
}

async function getFood(req, res, next) {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, restaurantId: req.admin.restaurantId }).populate('categoryId', 'name');
    if (!food) throw new AppError('Food not found', 404);
    return success(res, 200, 'Food retrieved', { food });
  } catch (error) {
    next(error);
  }
}

async function createFood(req, res, next) {
  let uploadedImage;
  try {
    const { name, categoryId, price, description = '', isAvailable = 'true', foodType = null } = req.body;
    if (typeof name !== 'string' || !name.trim()) throw new AppError('Food name is required', 400);
    if (typeof description !== 'string') throw new AppError('Description must be text', 400);
    const parsedPrice = parsePrice(price);
    const available = parseBoolean(isAvailable, 'isAvailable');
    const normalizedFoodType = foodType === 'null' || foodType === '' ? null : foodType;
    if (normalizedFoodType !== null && !['VEG', 'NON_VEG'].includes(normalizedFoodType)) throw new AppError('foodType must be VEG, NON_VEG, or null', 400);
    await validateCategory(categoryId, req.admin.restaurantId);

    if (req.file) uploadedImage = await uploadImage(req.file.buffer, 'foods');
    const food = await Food.create({
      restaurantId: req.admin.restaurantId,
      categoryId,
      name: name.trim(),
      description,
      price: parsedPrice,
      imageUrl: uploadedImage?.imageUrl || '',
      imagePublicId: uploadedImage?.imagePublicId || '',
      isAvailable: available,
      foodType: normalizedFoodType,
    });
    return success(res, 201, 'Food created', { food });
  } catch (error) {
    if (uploadedImage) {
      try {
        await deleteImage(uploadedImage.imagePublicId);
      } catch (cleanupError) {
        console.error('Failed to clean up an unused food image:', cleanupError.message);
      }
    }
    next(error);
  }
}

async function updateFood(req, res, next) {
  let uploadedImage;
  try {
    const food = await Food.findOne({ _id: req.params.foodId, restaurantId: req.admin.restaurantId }).select('+orderingVersion');
    if (!food) throw new AppError('Food not found', 404);

    if (req.body.name !== undefined) {
      if (typeof req.body.name !== 'string' || !req.body.name.trim()) throw new AppError('Food name is required', 400);
      food.name = req.body.name.trim();
    }
    if (req.body.categoryId !== undefined) {
      await validateCategory(req.body.categoryId, req.admin.restaurantId);
      food.categoryId = req.body.categoryId;
    }
    if (req.body.price !== undefined) {
      food.price = parsePrice(req.body.price);
    }
    if (req.body.description !== undefined) {
      if (typeof req.body.description !== 'string') throw new AppError('Description must be text', 400);
      food.description = req.body.description;
    }
    if (req.body.isAvailable !== undefined) food.isAvailable = parseBoolean(req.body.isAvailable, 'isAvailable');
    if (req.body.foodType !== undefined) {
      const normalizedFoodType = req.body.foodType === 'null' || req.body.foodType === '' ? null : req.body.foodType;
      if (normalizedFoodType !== null && !['VEG', 'NON_VEG'].includes(normalizedFoodType)) {
        throw new AppError('foodType must be VEG, NON_VEG, or null', 400);
      }
      food.foodType = normalizedFoodType;
    }

    const oldImagePublicId = food.imagePublicId;
    if (req.file) {
      uploadedImage = await uploadImage(req.file.buffer, 'foods');
      food.imageUrl = uploadedImage.imageUrl;
      food.imagePublicId = uploadedImage.imagePublicId;
    }

    const updated = await Food.findOneAndUpdate(
      orderingVersionFilter(food, { restaurantId: req.admin.restaurantId }),
      {
        $set: {
          name: food.name,
          categoryId: food.categoryId,
          price: food.price,
          description: food.description,
          isAvailable: food.isAvailable,
          foodType: food.foodType,
          imageUrl: food.imageUrl,
          imagePublicId: food.imagePublicId,
        },
        $inc: { orderingVersion: 1 },
      },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw new AppError('Food changed concurrently. Reload and retry.', 409, [], 'ORDERING_CONFLICT');
    let cleanupWarning = null;
    if (uploadedImage && oldImagePublicId) {
      try {
        await deleteImage(oldImagePublicId);
      } catch (cleanupError) {
        cleanupWarning = 'New image saved, but old image cleanup failed';
        console.error(cleanupWarning, cleanupError.message);
      }
    }
    return success(res, 200, 'Food updated', { food: updated, cleanupWarning });
  } catch (error) {
    if (uploadedImage) {
      try {
        await deleteImage(uploadedImage.imagePublicId);
      } catch (cleanupError) {
        console.error('Failed to clean up an unused replacement image:', cleanupError.message);
      }
    }
    next(error);
  }
}

async function updateAvailability(req, res, next) {
  try {
    if (typeof req.body.isAvailable !== 'boolean') {
      throw new AppError('isAvailable must be a boolean', 400);
    }
    const current = await Food.findOne({ _id: req.params.foodId, restaurantId: req.admin.restaurantId }).select('+orderingVersion');
    if (!current) throw new AppError('Food not found', 404);
    const food = await Food.findOneAndUpdate(
      orderingVersionFilter(current, { restaurantId: req.admin.restaurantId }),
      { $set: { isAvailable: req.body.isAvailable }, $inc: { orderingVersion: 1 } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!food) throw new AppError('Food changed concurrently. Reload and retry.', 409, [], 'ORDERING_CONFLICT');
    return success(res, 200, 'Food availability updated', { food });
  } catch (error) {
    next(error);
  }
}

async function deleteFood(req, res, next) {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, restaurantId: req.admin.restaurantId }).select('+orderingVersion');
    if (!food) throw new AppError('Food not found', 404);
    const imagePublicId = food.imagePublicId;
    const deleted = await Food.deleteOne(orderingVersionFilter(food, { restaurantId: req.admin.restaurantId }));
    if (deleted.deletedCount !== 1) throw new AppError('Food changed concurrently. Reload and retry.', 409, [], 'ORDERING_CONFLICT');
    let cleanupWarning = null;
    if (imagePublicId) {
      try {
        await deleteImage(imagePublicId);
      } catch (cleanupError) {
        cleanupWarning = 'Food deleted, but image cleanup failed';
        console.error(cleanupWarning, cleanupError.message);
      }
    }
    return success(res, 200, 'Food deleted', { cleanupWarning });
  } catch (error) {
    next(error);
  }
}

async function deleteFoodImage(req, res, next) {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, restaurantId: req.admin.restaurantId }).select('+orderingVersion');
    if (!food) throw new AppError('Food not found', 404);
    const imagePublicId = food.imagePublicId;
    const updated = await Food.findOneAndUpdate(
      orderingVersionFilter(food, { restaurantId: req.admin.restaurantId }),
      { $set: { imageUrl: '', imagePublicId: '' }, $inc: { orderingVersion: 1 } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw new AppError('Food changed concurrently. Reload and retry.', 409, [], 'ORDERING_CONFLICT');

    let cleanupWarning = null;
    if (imagePublicId) {
      try {
        await deleteImage(imagePublicId);
      } catch (cleanupError) {
        cleanupWarning = 'Image removed from food, but storage cleanup failed';
        console.error(cleanupWarning, cleanupError.message);
      }
    }
    return success(res, 200, 'Food image removed', { food: updated, cleanupWarning });
  } catch (error) {
    next(error);
  }
}

module.exports = { getFoods, getFood, createFood, updateFood, updateAvailability, deleteFood, deleteFoodImage };
