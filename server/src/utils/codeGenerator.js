const crypto = require('crypto');

// No I, O, 0 or 1, so codes are easy to read out and type
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateGroupCode(length = 6) {
  let suffix = '';
  for (let i = 0; i < length; i += 1) {
    suffix += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return `KLK-${suffix}`;
}

module.exports = { generateGroupCode };
