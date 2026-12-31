const mongoose = require('mongoose');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trimmed string within [min, max] characters, otherwise null.
function cleanString(value, max, min = 1) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

const isObjectId = (id) => mongoose.isValidObjectId(id);

module.exports = { EMAIL_RE, cleanString, isObjectId };
