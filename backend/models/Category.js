const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'Display order must be an integer' },
    },
  },
  { timestamps: true }
);

categorySchema.index({ restaurantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Category', categorySchema);
