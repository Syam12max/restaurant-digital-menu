import assert from 'node:assert/strict';
import test from 'node:test';
import { API_ORIGIN } from '../src/services/apiConfig.js';
import { getFoodImageState, resolveImageUrl } from '../src/services/imageUrl.js';

test('relative food image paths resolve against the configured API origin', () => {
  assert.equal(
    resolveImageUrl('/uploads/foods/example.jpg', 'https://api.dineflow.test'),
    'https://api.dineflow.test/uploads/foods/example.jpg',
  );
  assert.equal(API_ORIGIN, 'http://localhost:5001');
});

test('absolute image URLs and local preview URLs are preserved', () => {
  const cloudinaryUrl = 'https://res.cloudinary.com/example/image/upload/food.jpg';
  const blobUrl = 'blob:http://localhost:5173/preview-id';
  assert.equal(resolveImageUrl(cloudinaryUrl), cloudinaryUrl);
  assert.equal(resolveImageUrl(blobUrl), blobUrl);
  assert.equal(resolveImageUrl('data:image/png;base64,abc'), 'data:image/png;base64,abc');
});

test('invalid or empty URLs select the fallback state', () => {
  assert.deepEqual(getFoodImageState('', ''), { type: 'fallback', src: '' });
  assert.deepEqual(getFoodImageState('javascript:alert(1)', ''), { type: 'fallback', src: '' });
});

test('an image that failed to load selects the fallback state', () => {
  const url = 'http://localhost:5001/uploads/foods/missing.jpg';
  assert.deepEqual(getFoodImageState(url, url), { type: 'fallback', src: '' });
});
