const Notification = require('../models/Notification');

async function notify(userId, { type, title, body, groupId = null }) {
  try {
    await Notification.create({ userId, type, title, body, groupId });
  } catch (err) {
    console.error('Could not create notification:', err.message);
  }
}

// 250000, 'NGN' -> "NGN 2,500.00"
function formatMoney(minorUnits, currency) {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(minorUnits / 100);
}

module.exports = { notify, formatMoney };