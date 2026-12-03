const mongoose = require('mongoose');

const restaurantSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    logoUrl: { type: String, default: '', maxlength: 2048 },
    logoPublicId: { type: String, default: '', maxlength: 255 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    openingHours: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, trim: true, default: '', maxlength: 1000 },
    menuSlug: { type: String, required: true, unique: true, default: 'menu' },
    acceptingOrders: { type: Boolean, default: false },
    orderingVersion: { type: Number, default: 0, min: 0, select: false },
  },
  {
    timestamps: true,
    toJSON: { transform(_document, result) { delete result.orderingVersion; return result; } },
  }
);

module.exports = mongoose.model('Restaurant', restaurantSchema);
