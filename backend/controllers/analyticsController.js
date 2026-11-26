const mongoose = require('mongoose');
const Food = require('../models/Food');
const Category = require('../models/Category');
const { success } = require('../utils/apiResponse');

async function getDashboardAnalytics(req, res, next) {
  try {
    const restaurantId = req.admin.restaurantId;
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);
    const now = new Date();
    const firstMonth = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [totalFoods, availableFoods, totalCategories, categoryCounts, monthlyCounts] = await Promise.all([
      Food.countDocuments({ restaurantId }),
      Food.countDocuments({ restaurantId, isAvailable: true }),
      Category.countDocuments({ restaurantId }),
      Food.aggregate([
        { $match: { restaurantId: restaurantObjectId } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
        { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        { $project: { _id: 0, categoryId: '$_id', name: { $ifNull: ['$category.name', 'Uncategorized'] }, count: 1 } },
        { $sort: { name: 1 } },
      ]),
      Food.aggregate([
        { $match: { restaurantId: restaurantObjectId, createdAt: { $gte: firstMonth } } },
        { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, count: { $sum: 1 } } },
      ]),
    ]);

    const byMonth = new Map(monthlyCounts.map((entry) => [`${entry._id.year}-${entry._id.month}`, entry.count]));
    const menuGrowth = [];
    for (let offset = 0; offset < 6; offset += 1) {
      const month = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + offset, 1);
      menuGrowth.push({
        month: month.toLocaleString('en', { month: 'short', year: 'numeric' }),
        foodsAdded: byMonth.get(`${month.getFullYear()}-${month.getMonth() + 1}`) || 0,
      });
    }

    return success(res, 200, 'Dashboard analytics retrieved', {
      totalFoods,
      totalCategories,
      availableFoods,
      unavailableFoods: totalFoods - availableFoods,
      categoryDistribution: categoryCounts,
      menuGrowth,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getDashboardAnalytics };
