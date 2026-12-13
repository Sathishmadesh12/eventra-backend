const crypto = require('crypto');

/** Wrap async route handlers so errors reach the error middleware. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Consistent success envelope. */
const ok = (res, data, message, status = 200) => res.status(status).json({ success: true, message, data });

const getPagination = (query, defaults = { limit: 12, max: 100 }) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaults.limit, 1), defaults.max);
  return { page, limit, offset: (page - 1) * limit };
};

const paged = ({ rows, count }, { page, limit }) => ({
  items: rows,
  meta: { page, limit, total: count, totalPages: Math.max(Math.ceil(count / limit), 1) },
});

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I to avoid confusion at check-in
const generateTicketCode = () => {
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i += 1) code += ALPHABET[bytes[i] % ALPHABET.length];
  return `EVT-${code.slice(0, 4)}-${code.slice(4)}`;
};

const slugify = (s) =>
  String(s)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = { asyncHandler, ok, getPagination, paged, generateTicketCode, slugify, hashToken };
