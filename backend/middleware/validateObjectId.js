const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

function validateObjectId(req, res, next) {
  const id = req.params.categoryId || req.params.foodId || req.params.pinId;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError('Invalid record identifier', 400));
  }
  next();
}

module.exports = validateObjectId;
