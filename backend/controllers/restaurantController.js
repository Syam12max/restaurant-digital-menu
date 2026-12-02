const Restaurant = require('../models/Restaurant');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');
const { uploadImage, deleteImage } = require('../utils/imageStorage');

const publicFields = 'name description logoUrl address phone openingHours menuSlug';
const editableFields = ['name', 'description', 'address', 'phone', 'openingHours'];

async function getPublicRestaurant(req, res, next) {
  try {
    const restaurant = await Restaurant.findOne({ menuSlug: 'menu' }).select(publicFields);
    if (!restaurant) throw new AppError('Restaurant menu not configured', 404);
    return success(res, 200, 'Restaurant retrieved', { restaurant });
  } catch (error) {
    next(error);
  }
}

async function getSettings(req, res, next) {
  try {
    const restaurant = await Restaurant.findById(req.admin.restaurantId).select(publicFields);
    if (!restaurant) throw new AppError('Restaurant not found', 404);
    return success(res, 200, 'Restaurant settings retrieved', { restaurant });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req, res, next) {
  try {
    const restaurant = await Restaurant.findById(req.admin.restaurantId);
    if (!restaurant) throw new AppError('Restaurant not found', 404);

    for (const field of editableFields) {
      if (req.body[field] === undefined) continue;
      if (typeof req.body[field] !== 'string') throw new AppError(`${field} must be text`, 400);
      if (field !== 'description' && !req.body[field].trim()) {
        throw new AppError(`${field} is required`, 400);
      }
      restaurant[field] = req.body[field].trim();
    }

    await restaurant.save();
    return success(res, 200, 'Restaurant settings updated', {
      restaurant: await Restaurant.findById(restaurant._id).select(publicFields),
    });
  } catch (error) {
    next(error);
  }
}

async function updateLogo(req, res, next) {
  let uploaded;
  let persisted = false;
  try {
    if (!req.file) throw new AppError('An image file is required', 400);
    const restaurant = await Restaurant.findById(req.admin.restaurantId);
    if (!restaurant) throw new AppError('Restaurant not found', 404);

    uploaded = await uploadImage(req.file.buffer, 'logos');
    const previousPublicId = restaurant.logoPublicId;
    restaurant.logoUrl = uploaded.imageUrl;
    restaurant.logoPublicId = uploaded.imagePublicId;
    await restaurant.save();
    persisted = true;

    let cleanupWarning = null;
    if (previousPublicId) {
      try {
        await deleteImage(previousPublicId);
      } catch (cleanupError) {
        cleanupWarning = 'Logo updated, but previous logo cleanup failed';
        console.error(cleanupWarning, cleanupError.message);
      }
    }
    return success(res, 200, 'Restaurant logo updated', {
      restaurant: await Restaurant.findById(restaurant._id).select(publicFields),
      cleanupWarning,
    });
  } catch (error) {
    if (uploaded && !persisted) {
      try {
        await deleteImage(uploaded.imagePublicId);
      } catch (cleanupError) {
        console.error('Failed to clean up an unused restaurant logo:', cleanupError.message);
      }
    }
    next(error);
  }
}

async function deleteLogo(req, res, next) {
  try {
    const restaurant = await Restaurant.findById(req.admin.restaurantId);
    if (!restaurant) throw new AppError('Restaurant not found', 404);
    const oldPublicId = restaurant.logoPublicId;
    restaurant.logoUrl = '';
    restaurant.logoPublicId = '';
    await restaurant.save();

    let cleanupWarning = null;
    if (oldPublicId) {
      try {
        await deleteImage(oldPublicId);
      } catch (cleanupError) {
        cleanupWarning = 'Logo removed, but image cleanup failed';
        console.error(cleanupWarning, cleanupError.message);
      }
    }
    // Return the updated restaurant so clients (Settings logo preview) can
    // clear the removed logo without reloading the page.
    return success(res, 200, 'Restaurant logo removed', {
      restaurant: await Restaurant.findById(restaurant._id).select(publicFields),
      cleanupWarning,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getPublicRestaurant, getSettings, updateSettings, updateLogo, deleteLogo };
