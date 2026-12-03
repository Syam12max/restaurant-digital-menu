function currentOrderingVersion(document) {
  return Number.isInteger(document.orderingVersion) ? document.orderingVersion : 0;
}

function orderingVersionFilter(document, additional = {}) {
  const version = currentOrderingVersion(document);
  return {
    ...additional,
    _id: document._id,
    $or: [
      { orderingVersion: version },
      ...(version === 0 ? [{ orderingVersion: { $exists: false } }] : []),
    ],
  };
}

module.exports = { currentOrderingVersion, orderingVersionFilter };
