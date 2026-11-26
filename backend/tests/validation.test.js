const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePrice, parseBoolean, escapeRegex } = require('../utils/validation');
const Food = require('../models/Food');
const Category = require('../models/Category');

test('price validation accepts finite non-negative values only', () => {
  assert.equal(parsePrice('12.50'), 12.5);
  assert.equal(parsePrice(0), 0);
  for (const value of ['', 'NaN', 'Infinity', -1, null]) {
    assert.throws(() => parsePrice(value), { statusCode: 400 });
  }
});

test('availability parser rejects truthy non-boolean strings', () => {
  assert.equal(parseBoolean(false, 'isAvailable'), false);
  assert.equal(parseBoolean('true', 'isAvailable'), true);
  assert.throws(() => parseBoolean('falsey', 'isAvailable'), { statusCode: 400 });
  assert.throws(() => parseBoolean(1, 'isAvailable'), { statusCode: 400 });
});

test('search values are escaped before use in regular expressions', () => {
  assert.equal(escapeRegex('Soup (hot)+'), 'Soup \\(hot\\)\\+');
});

test('food schema rejects NaN and infinite prices', async () => {
  const identity = new Food({
    restaurantId: new Food()._id,
    categoryId: new Category()._id,
    name: 'Test dish',
    price: Number.NaN,
  });
  await assert.rejects(identity.validate());
  identity.price = Number.POSITIVE_INFINITY;
  await assert.rejects(identity.validate());
});

test('category schema requires a non-negative integer display order', async () => {
  const category = new Category({
    restaurantId: new Category()._id,
    name: 'Sides',
    displayOrder: 1.5,
  });
  await assert.rejects(category.validate());
});
