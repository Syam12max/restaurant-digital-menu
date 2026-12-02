const QRCode = require('qrcode');
const net = require('node:net');
const QRMenu = require('../models/QRMenu');
const AppError = require('../utils/AppError');
const { success } = require('../utils/apiResponse');

function getPublicMenuUrl() {
  if (!process.env.PUBLIC_MENU_URL) {
    throw new AppError('PUBLIC_MENU_URL is not configured', 503);
  }

  let menuUrl;
  try {
    menuUrl = new URL(process.env.PUBLIC_MENU_URL);
  } catch {
    throw new AppError('PUBLIC_MENU_URL must be an absolute URL', 500);
  }
  if (!['http:', 'https:'].includes(menuUrl.protocol) || menuUrl.pathname.replace(/\/+$/, '') !== '/menu' ||
      menuUrl.username || menuUrl.password || menuUrl.search || menuUrl.hash) {
    throw new AppError('PUBLIC_MENU_URL must be a public /menu URL without credentials or query values', 500);
  }
  if (process.env.NODE_ENV === 'production') {
    const hostname = menuUrl.hostname.toLowerCase().replace(/\.$/, '');
    const isLocalHostname = hostname === 'localhost' || hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') || hostname === '0.0.0.0' ||
      (net.isIP(hostname) === 4 && Number(hostname.split('.')[0]) === 127) ||
      hostname === '[::1]';
    if (menuUrl.protocol !== 'https:' || isLocalHostname) {
      throw new AppError('PUBLIC_MENU_URL must use HTTPS and a publicly reachable hostname in production', 500);
    }
  }
  // Canonical form without a trailing slash so equivalent configs
  // (e.g. ".../menu" vs ".../menu/") store and compare identically.
  return menuUrl.toString().replace(/\/+$/, '');
}

function equivalentUrls(a, b) {
  const normalize = (value) => {
    try {
      return new URL(value).toString().replace(/\/+$/, '');
    } catch {
      return String(value).replace(/\/+$/, '');
    }
  };
  return normalize(a) === normalize(b);
}

async function generateQr(req, res, next) {
  try {
    const menuUrl = getPublicMenuUrl();
    const qrImageUrl = await QRCode.toDataURL(menuUrl, {
      type: 'image/png',
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 512,
    });
    const qrMenu = await QRMenu.findOneAndUpdate(
      { restaurantId: req.admin.restaurantId },
      { menuUrl, qrImageUrl },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return success(res, 200, 'Menu QR code generated', { qrMenu });
  } catch (error) {
    next(error);
  }
}

async function getQr(req, res, next) {
  try {
    const qrMenu = await QRMenu.findOne({ restaurantId: req.admin.restaurantId });
    if (!qrMenu) throw new AppError('QR code has not been generated yet', 404);
    if (qrMenu.menuUrl !== getPublicMenuUrl() && !equivalentUrls(qrMenu.menuUrl, getPublicMenuUrl())) {
      throw new AppError('Saved QR code URL differs from configured public menu URL; regenerate it', 409);
    }
    return success(res, 200, 'Menu QR code retrieved', { qrMenu });
  } catch (error) {
    next(error);
  }
}

module.exports = { getQr, generateQr, getPublicMenuUrl, equivalentUrls };
