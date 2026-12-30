const jwt = require('jsonwebtoken');
const config = require('../config');
const { User } = require('../models');
const { unauthorized, forbidden } = require('../utils/errors');
const asyncHandler = require('../utils/asyncHandler');

const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret);
  } catch {
    throw unauthorized('Invalid or expired token', 'TOKEN_INVALID');
  }

  const user = await User.findByPk(payload.sub);
  if (!user) throw unauthorized('User no longer exists', 'TOKEN_INVALID');

  // Single login at a time: only the most recent session id is valid.
  if (user.currentSessionId !== payload.sid) {
    throw unauthorized(
      'You have logged in from another browser, so you have been logged out here.',
      'SESSION_INVALIDATED',
    );
  }

  req.user = user;
  req.sessionId = payload.sid;
  next();
});

const requireAdmin = (req, res, next) =>
  req.user.role === 'admin' ? next() : next(forbidden('Admin access required'));

module.exports = { authenticate, requireAdmin };
