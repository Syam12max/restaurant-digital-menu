import assert from 'node:assert/strict';
import test from 'node:test';
import { formatInr, formatInrOrDash } from '../src/utils/currency.js';

// --- formatInr ---

test('formatInr: whole numbers use two decimal places', () => {
  const result = formatInr(120);
  assert.ok(result.startsWith('₹'), `expected ₹ prefix, got: ${result}`);
  assert.ok(result.endsWith('.00'), `expected .00 suffix, got: ${result}`);
});

test('formatInr: decimals are preserved to two places', () => {
  const result = formatInr(1250.5);
  assert.ok(result.endsWith('.50'), `expected .50 suffix, got: ${result}`);
});

test('formatInr: en-IN lakh grouping — 125000 becomes ₹1,25,000.00', () => {
  const result = formatInr(125000);
  // en-IN groups: 1,25,000
  assert.equal(result, '₹1,25,000.00');
});

test('formatInr: en-IN crore grouping — 10000000 becomes ₹1,00,00,000.00', () => {
  const result = formatInr(10000000);
  assert.equal(result, '₹1,00,00,000.00');
});

test('formatInr: accepts numeric strings', () => {
  const result = formatInr('99.99');
  assert.ok(result !== null, 'expected non-null for numeric string');
  assert.ok(result.includes('99.99'), `got: ${result}`);
});

test('formatInr: zero returns ₹0.00', () => {
  const result = formatInr(0);
  assert.equal(result, '₹0.00');
});

test('formatInr: returns null for NaN', () => {
  assert.equal(formatInr(NaN), null);
});

test('formatInr: returns null for null', () => {
  assert.equal(formatInr(null), null);
});

test('formatInr: returns null for undefined', () => {
  assert.equal(formatInr(undefined), null);
});

test('formatInr: returns null for non-numeric string', () => {
  assert.equal(formatInr('abc'), null);
});

test('formatInr: returns null for empty string', () => {
  assert.equal(formatInr(''), null);
});

// --- formatInrOrDash ---

test('formatInrOrDash: returns formatted value for valid price', () => {
  const result = formatInrOrDash(500);
  assert.equal(result, '₹500.00');
});

test('formatInrOrDash: returns em dash for invalid input', () => {
  assert.equal(formatInrOrDash(null), '—');
  assert.equal(formatInrOrDash(undefined), '—');
  assert.equal(formatInrOrDash('bad'), '—');
});
