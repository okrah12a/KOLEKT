const MAX_LENGTH = 2000;

function validateMessage(body) {
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const errors = {};

  if (!text) errors.text = 'Write a message.';
  else if (text.length > MAX_LENGTH) errors.text = `Keep messages under ${MAX_LENGTH} characters.`;

  return { values: { text }, errors };
}

module.exports = { validateMessage };