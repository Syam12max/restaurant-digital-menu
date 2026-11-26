const AppError = require('./AppError');

function parsePrice(value) {
  if (value === undefined || value === null || value === '' || (typeof value !== 'number' && typeof value !== 'string')) {
    throw new AppError('A valid non-negative price is required', 400);
  }
  if (typeof value === 'string' && !value.trim()) {
    throw new AppError('A valid non-negative price is required', 400);
  }
  const price = Number(value);
  if (!Number.isFinite(price) || price < 0) {
    throw new AppError('A valid non-negative price is required', 400);
  }
  return price;
}

function parseBoolean(value, fieldName) {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new AppError(`${fieldName} must be a boolean`, 400);
}

function escapeRegex(value) {
  if (typeof value !== 'string') throw new AppError('Search must be text', 400);
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { parsePrice, parseBoolean, escapeRegex };
