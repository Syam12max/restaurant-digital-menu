import { formatInrOrDash } from './currency';

export function formatPaise(paise) {
  return Number.isSafeInteger(paise) ? formatInrOrDash(paise / 100) : '—';
}

export function rupeesToPaise(rupees) {
  const amount = Number(rupees);
  return Number.isFinite(amount) && amount >= 0 ? Math.round((amount + Number.EPSILON) * 100) : 0;
}
