const mongoose = require('mongoose');

const foodSchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    price: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isFinite, message: 'Price must be a finite number' },
    },
    imageUrl: { type: String, trim: true, default: '' },
    imagePublicId: { type: String, trim: true, default: '' },
    isAvailable: { type: Boolean, default: true },
    foodType: { type: String, enum: ['VEG', 'NON_VEG', null], default: null },
    orderingVersion: { type: Number, default: 0, min: 0, select: false },
  },
  {
    timestamps: true,
    toJSON: { transform(_document, result) { delete result.orderingVersion; return result; } },
  }
);

foodSchema.index({ restaurantId: 1, categoryId: 1 });
foodSchema.index({ restaurantId: 1, isAvailable: 1 });

module.exports = mongoose.model('Food', foodSchema);
