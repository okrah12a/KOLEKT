const {
  CURRENCIES,
  CATEGORIES,
  FREQUENCIES,
  SPLIT_MODES,
} = require('../config/constants');
const { str, isObjectId, toInt, toBool, toDateOnly } = require('./common');

const MAX_TARGET = 10_000_000_000_000; // 100 billion in major units, in minor units
const NAME_MESSAGE = 'Enter a group name (2 to 100 characters).';

// Fields that can't change once a group exists (members and payments depend on them)
const LOCKED_FIELDS = ['currency', 'targetAmount', 'splitMode', 'plannedMembers'];

// Works for multipart (everything is a string) and JSON bodies.
function validateCreateGroup(body) {
  const errors = {};
  const values = {};

  const name = str(body.name);
  if (name.length < 2 || name.length > 100) errors.name = NAME_MESSAGE;
  else values.name = name;

  const description = str(body.description);
  if (description.length > 1000) errors.description = 'Keep the description under 1000 characters.';
  else values.description = description;

  if (!CATEGORIES.includes(body.category)) {
    errors.category = `Choose one of: ${CATEGORIES.join(', ')}.`;
  } else values.category = body.category;

  if (!CURRENCIES.includes(body.currency)) {
    errors.currency = `Choose one of: ${CURRENCIES.join(', ')}.`;
  } else values.currency = body.currency;

  const targetAmount = toInt(body.targetAmount);
  if (targetAmount === null || targetAmount < 1 || targetAmount > MAX_TARGET) {
    errors.targetAmount = 'Enter the target as a whole number in minor units (e.g. kobo).';
  } else values.targetAmount = targetAmount;

  if (!SPLIT_MODES.includes(body.splitMode)) {
    errors.splitMode = `Choose one of: ${SPLIT_MODES.join(', ')}.`;
  } else values.splitMode = body.splitMode;

  const hasPlanned = body.plannedMembers !== undefined && body.plannedMembers !== '';
  if (values.splitMode === 'equal' || hasPlanned) {
    const plannedMembers = toInt(body.plannedMembers);
    if (plannedMembers === null || plannedMembers < 2 || plannedMembers > 10000) {
      errors.plannedMembers = 'Enter a planned member count of at least 2.';
    } else values.plannedMembers = plannedMembers;
  }

  let startDate = null;
  if (body.startDate !== undefined && body.startDate !== '' && body.startDate !== null) {
    startDate = toDateOnly(body.startDate);
    if (!startDate) errors.startDate = 'Enter the start date as YYYY-MM-DD.';
    else values.startDate = startDate;
  }

  const deadline = toDateOnly(body.deadline);
  if (!deadline) errors.deadline = 'Enter the payment deadline as YYYY-MM-DD.';
  else if (startDate && deadline < startDate) {
    errors.deadline = 'The payment deadline cannot be earlier than the start date.';
  } else values.deadline = deadline;

  if (!FREQUENCIES.includes(body.frequency)) {
    errors.frequency = `Choose one of: ${FREQUENCIES.join(', ')}.`;
  } else values.frequency = body.frequency;

  ['isPublic', 'chatEnabled', 'remindersEnabled'].forEach((field) => {
    const value = toBool(body[field], true);
    if (value === null) errors[field] = 'Must be true or false.';
    else values[field] = value;
  });

  return { values, errors };
}

// Any subset of the editable fields. Date order is checked in the controller
// because it needs the group's current dates.
function validateGroupUpdate(body) {
  const errors = {};
  const values = {};

  LOCKED_FIELDS.forEach((field) => {
    if (body[field] !== undefined) {
      errors[field] = 'This cannot be changed after the group is created.';
    }
  });

  if (body.name !== undefined) {
    const name = str(body.name);
    if (name.length < 2 || name.length > 100) errors.name = NAME_MESSAGE;
    else values.name = name;
  }

  if (body.description !== undefined) {
    const description = str(body.description);
    if (description.length > 1000) errors.description = 'Keep the description under 1000 characters.';
    else values.description = description;
  }

  if (body.category !== undefined) {
    if (!CATEGORIES.includes(body.category)) errors.category = `Choose one of: ${CATEGORIES.join(', ')}.`;
    else values.category = body.category;
  }

  if (body.frequency !== undefined) {
    if (!FREQUENCIES.includes(body.frequency)) errors.frequency = `Choose one of: ${FREQUENCIES.join(', ')}.`;
    else values.frequency = body.frequency;
  }

  if (body.startDate !== undefined) {
    if (body.startDate === null || body.startDate === '') values.startDate = null;
    else {
      const startDate = toDateOnly(body.startDate);
      if (!startDate) errors.startDate = 'Enter the start date as YYYY-MM-DD.';
      else values.startDate = startDate;
    }
  }

  if (body.deadline !== undefined) {
    const deadline = toDateOnly(body.deadline);
    if (!deadline) errors.deadline = 'Enter the payment deadline as YYYY-MM-DD.';
    else values.deadline = deadline;
  }

  ['isPublic', 'chatEnabled', 'remindersEnabled'].forEach((field) => {
    if (body[field] !== undefined) {
      const value = toBool(body[field], undefined);
      if (value === null || value === undefined) errors[field] = 'Must be true or false.';
      else values[field] = value;
    }
  });

  if (!Object.keys(values).length && !Object.keys(errors).length) {
    errors.body = 'Send at least one field to update.';
  }

  return { values, errors };
}

function validateJoin(body) {
  const errors = {};
  const code = str(body.code).replace(/\s+/g, '').toUpperCase();

  if (!code || code.length > 20) errors.code = 'Enter the group code.';

  return { values: { code }, errors };
}

function validateMemberStatus(body) {
  const errors = {};
  if (body.status !== 'approved' && body.status !== 'rejected') {
    errors.status = 'Status must be "approved" or "rejected".';
  }
  return { values: { status: body.status }, errors };
}

// Shape only. The controller checks the amounts against the approved members.
function validateSplit(body) {
  const errors = {};
  const { memberAmounts } = body;

  if (!Array.isArray(memberAmounts) || memberAmounts.length < 1 || memberAmounts.length > 500) {
    errors.memberAmounts = 'Send memberAmounts as a list of { userId, amount }.';
    return { values: {}, errors };
  }

  const seen = new Set();
  const cleaned = [];

  for (const item of memberAmounts) {
    const amount = item ? toInt(item.amount) : null;
    if (!item || !isObjectId(item.userId) || amount === null || amount < 1) {
      errors.memberAmounts = 'Each entry needs a valid userId and a whole amount above 0 (minor units).';
      break;
    }
    if (seen.has(item.userId)) {
      errors.memberAmounts = 'Each member can appear only once.';
      break;
    }
    seen.add(item.userId);
    cleaned.push({ userId: item.userId, amount });
  }

  return { values: { memberAmounts: cleaned }, errors };
}

module.exports = {
  validateCreateGroup,
  validateGroupUpdate,
  validateJoin,
  validateMemberStatus,
  validateSplit,
};
