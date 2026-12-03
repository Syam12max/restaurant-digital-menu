const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  foodId: { type: mongoose.Schema.Types.ObjectId, ref: 'Food' },
  name: { type: String, required: true, maxlength: 120 },
  unitPricePaise: { type: Number, min: 0, validate: Number.isInteger },
  quantity: { type: Number, required: true, min: 1, max: 99, validate: Number.isInteger },
  lineTotalPaise: { type: Number, min: 0, validate: Number.isInteger },
  foodType: { type: String, enum: ['VEG', 'NON_VEG', null], default: null },
  imageUrl: { type: String, default: '', maxlength: 2048 },
  // Legacy item fields remain readable without rewriting historical documents.
  price: Number,
  subtotal: Number,
}, { _id: false, strict: false });

const transitionSchema = new mongoose.Schema({
  status: { type: String, required: true, enum: ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'] },
  changedAt: { type: Date, required: true },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  schemaVersion: { type: Number },
  restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
  orderNumber: { type: String, required: true },
  customerName: { type: String, maxlength: 120 },
  customerPhone: { type: String, maxlength: 40 },
  customerAddress: { type: String, maxlength: 500 },
  deliveryPinCode: { type: String, match: /^\d{6}$/ },
  specialInstructions: { type: String, maxlength: 500, default: '' },
  items: { type: [itemSchema], required: true },
  // Legacy fields are retained and left untouched; new order amounts use paise.
  totalAmount: Number,
  subtotalPaise: { type: Number, min: 0, validate: Number.isInteger },
  deliveryChargePaise: { type: Number, min: 0, validate: Number.isInteger },
  totalPaise: { type: Number, min: 0, validate: Number.isInteger },
  status: {
    type: String,
    required: true,
    enum: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  },
  statusHistory: { type: [transitionSchema], default: [] },
  trackingTokenHash: { type: String, select: false },
  trackingTokenEncryption: {
    algorithm: { type: String, select: false },
    keyVersion: { type: String, select: false },
    iv: { type: String, select: false },
    authTag: { type: String, select: false },
    ciphertext: { type: String, select: false },
  },
  idempotency: {
    key: { type: String, select: false },
    payloadHash: { type: String, select: false },
    createdAt: { type: Date, select: false },
    expiresAt: { type: Date, select: false },
  },
}, { timestamps: true, strict: false, autoIndex: false });

orderSchema.index({ trackingTokenHash: 1 }, {
  unique: true,
  partialFilterExpression: { trackingTokenHash: { $type: 'string' } },
});
orderSchema.index({ restaurantId: 1, 'idempotency.key': 1 }, {
  unique: true,
  partialFilterExpression: { 'idempotency.key': { $type: 'string' } },
});
orderSchema.index({ restaurantId: 1, createdAt: -1 });
orderSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema, 'orders');
