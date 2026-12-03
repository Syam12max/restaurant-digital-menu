const mongoose = require('mongoose');

const serviceablePinSchema = new mongoose.Schema({
  pinCode: { type: String, required: true, match: /^\d{6}$/ },
  deliveryChargePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  minimumOrderPaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
  estimatedDeliveryMinutes: { type: Number, required: true, min: 1, max: 1440, validate: Number.isInteger },
  isEnabled: { type: Boolean, default: true },
  orderingVersion: { type: Number, default: 0, min: 0, select: false },
}, {
  timestamps: true,
  autoIndex: false,
  toJSON: { transform(_document, result) { delete result.orderingVersion; return result; } },
});

serviceablePinSchema.index({ pinCode: 1 }, { unique: true });
serviceablePinSchema.index({ isEnabled: 1, pinCode: 1 });

module.exports = mongoose.model('ServiceablePin', serviceablePinSchema);
