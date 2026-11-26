const mongoose = require('mongoose');

const qrMenuSchema = new mongoose.Schema(
  {
    restaurantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true, unique: true },
    menuUrl: { type: String, required: true, trim: true },
    qrImageUrl: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('QRMenu', qrMenuSchema);
