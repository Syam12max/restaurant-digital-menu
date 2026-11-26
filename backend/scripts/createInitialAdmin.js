require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDatabase = require('../config/db');
const Admin = require('../models/Admin');
const Restaurant = require('../models/Restaurant');

async function createInitialAdmin() {
  const email = process.env.INITIAL_ADMIN_EMAIL;
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  const name = process.env.INITIAL_ADMIN_NAME || 'Restaurant Administrator';

  if (!email || !password) {
    throw new Error('INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD are required');
  }
  if (password.length < 8) {
    throw new Error('INITIAL_ADMIN_PASSWORD must be at least 8 characters');
  }

  try {
    await connectDatabase();

    let restaurant = await Restaurant.findOne({ menuSlug: 'menu' });
    if (!restaurant) {
      restaurant = await Restaurant.create({
        name: process.env.RESTAURANT_NAME || 'DineFlow Restaurant',
        address: process.env.RESTAURANT_ADDRESS || 'Address not configured',
        phone: process.env.RESTAURANT_PHONE || 'Phone not configured',
        openingHours: process.env.RESTAURANT_HOURS || 'Hours not configured',
        description: process.env.RESTAURANT_DESCRIPTION || '',
        menuSlug: 'menu',
      });
    }

    const existing = await Admin.findOne({ email: email.toLowerCase() });
    if (existing) {
      console.log('Initial administrator already exists.');
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await Admin.create({ name, email: email.toLowerCase(), passwordHash, restaurantId: restaurant._id });
    console.log(`Initial administrator created: ${email.toLowerCase()}`);
  } finally {
    await mongoose.disconnect();
  }
}

createInitialAdmin().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
