const Restaurant = require('../models/Restaurant');
const Category = require('../models/Category');
const Food = require('../models/Food');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const { escapeRegex } = require('../utils/validation');
const mongoose = require('mongoose');

async function getPublicMenu(req, res, next) {
  try {
    const restaurant = await Restaurant.findOne({ menuSlug: 'menu' })
      .select('name description logoUrl address phone openingHours menuSlug acceptingOrders');
    if (!restaurant) throw new AppError('Restaurant menu not configured', 404);

    const filter = { restaurantId: restaurant._id };
    if (req.query.categoryId) {
      if (!mongoose.Types.ObjectId.isValid(req.query.categoryId)) {
        throw new AppError('Invalid category identifier', 400);
      }
      filter.categoryId = req.query.categoryId;
    }
    if (req.query.search !== undefined) {
      if (typeof req.query.search !== 'string') throw new AppError('Search must be text', 400);
      if (req.query.search.trim()) {
        filter.$or = [
          { name: { $regex: escapeRegex(req.query.search.trim()), $options: 'i' } },
          { description: { $regex: escapeRegex(req.query.search.trim()), $options: 'i' } },
        ];
      }
    }

    const [menuFoods, foods] = await Promise.all([
      Food.find({ restaurantId: restaurant._id }).select('categoryId'),
      Food.find(filter)
      .select('name description price imageUrl isAvailable foodType categoryId')
      .populate('categoryId', 'name')
      .sort({ name: 1 }),
    ]);
    const visibleCategoryIds = new Set(menuFoods.map((food) => String(food.categoryId)));
    const categories = await Category.find({ restaurantId: restaurant._id, _id: { $in: [...visibleCategoryIds] } })
      .select('name displayOrder')
      .sort({ displayOrder: 1, name: 1 });

    return success(res, 200, 'Public menu retrieved', {
      restaurant: { ...restaurant.toJSON(), acceptingOrders: restaurant.acceptingOrders === true },
      categories,
      foods: foods.map((food) => ({ ...food.toJSON(), foodType: food.foodType || null })),
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getPublicMenu };
