const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format a numeric price as Indian Rupees (e.g. 125000 -> "₹1,25,000.00").
 * Accepts numbers or numeric strings. Returns null for invalid/empty input
 * so callers can decide how to render a missing price.
 */
export function formatInr(price) {
  if (typeof price === 'string' && price.trim() === '') return null;
  const value = typeof price === 'string' ? Number(price) : price;
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return inrFormatter.format(value);
}

/**
 * Format a price for display, falling back to an em dash when invalid.
 */
export function formatInrOrDash(price) {
  return formatInr(price) ?? '—';
}
