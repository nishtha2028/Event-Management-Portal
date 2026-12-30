const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Joi = require('joi');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const { User } = require('../models');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const { unauthorized } = require('../utils/errors');
const { notifySessionReplaced } = require('../socket');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: config.loginRateLimit.windowMs,
  limit: config.loginRateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, code: 'RATE_LIMITED', message: 'Too many login attempts. Please try again later.' },
});

const loginSchema = Joi.object({
  username: Joi.string().trim().min(3).max(50).required(),
  password: Joi.string().min(6).max(100).required(),
});

// Valid bcrypt hash used to keep response time similar when the username does not exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const publicUser = (u) => ({ id: u.id, name: u.name, username: u.username, email: u.email, role: u.role });

router.post(
  '/login',
  loginLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;
    const user = await User.findOne({ where: { username } });
    const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
    if (!user || !ok) throw unauthorized('Invalid username or password', 'INVALID_CREDENTIALS');

    // New session replaces any previous one: the old browser is told in real time and its token dies.
    const previousSid = user.currentSessionId;
    const sid = crypto.randomUUID();
    await user.update({ currentSessionId: sid });
    notifySessionReplaced(previousSid);

    const token = jwt.sign({ sub: user.id, sid, role: user.role }, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });
    res.json({ success: true, data: { token, user: publicUser(user), replacedPreviousSession: Boolean(previousSid) } });
  }),
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await req.user.update({ currentSessionId: null });
    res.json({ success: true, message: 'Logged out' });
  }),
);

router.get('/me', authenticate, (req, res) => res.json({ success: true, data: { user: publicUser(req.user) } }));

module.exports = router;
