// Currencies the app supports for now (Paystack: NGN, GHS, KES, USD).
const CURRENCIES = ['NGN', 'USD', 'GHS', 'KES'];

const CATEGORIES = [
  'trips_events',
  'clubs_associations',
  'family_friends',
  'workplace',
  'community_project',
];
const FREQUENCIES = ['one_time', 'weekly', 'monthly'];
const SPLIT_MODES = ['equal', 'custom'];
const MEMBER_ROLES = ['owner', 'member'];
const MEMBERSHIP_STATUSES = ['pending', 'approved', 'rejected'];

const PAYMENT_METHODS = ['card', 'bank_transfer', 'ussd', 'mobile_money'];
const TRANSACTION_STATUSES = ['pending', 'success', 'failed'];

// Our payment method -> Paystack checkout channels
const METHOD_CHANNELS = {
  card: ['card'],
  bank_transfer: ['bank_transfer'],
  ussd: ['ussd'],
  mobile_money: ['mobile_money'],
};

const NOTIFICATION_TYPES = [
  'join_request',
  'join_approved',
  'join_rejected',
  'payment_success',
  'payment_failed',
];

const BCRYPT_COST = 12;

module.exports = {
  CURRENCIES,
  CATEGORIES,
  FREQUENCIES,
  SPLIT_MODES,
  MEMBER_ROLES,
  MEMBERSHIP_STATUSES,
  PAYMENT_METHODS,
  TRANSACTION_STATUSES,
  METHOD_CHANNELS,
  NOTIFICATION_TYPES,
  BCRYPT_COST,
};
