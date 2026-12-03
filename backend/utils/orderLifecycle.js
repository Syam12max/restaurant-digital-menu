const STATUSES = Object.freeze(['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED']);

function isValidNextStatus(current, proposed) {
  const currentIndex = STATUSES.indexOf(current);
  return currentIndex >= 0 && STATUSES[currentIndex + 1] === proposed;
}

module.exports = { STATUSES, isValidNextStatus };
