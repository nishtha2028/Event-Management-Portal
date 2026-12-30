const express = require('express');
const Joi = require('joi');
const { authenticate, requireAdmin } = require('../middleware/auth');
const resolveTimezone = require('../middleware/timezone');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const eventService = require('../services/eventService');

const router = express.Router();

const listSchema = Joi.object({
  status: Joi.string().valid('all', 'published', 'not_published', 'deleted').default('all'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  tz: Joi.string().optional(),
});

const deleteSchema = Joi.object({
  type: Joi.string().valid('temporary', 'permanent').default('temporary'),
});

router.use(authenticate, requireAdmin, resolveTimezone);

// All events with author info + media. status=published means publish time has passed.
router.get(
  '/events',
  validate(listSchema, 'query'),
  asyncHandler(async (req, res) => {
    const { items, pagination } = await eventService.listAdmin({ ...req.query, timezone: req.timezone });
    res.json({ success: true, timezone: req.timezone, data: items, pagination });
  }),
);

router.delete(
  '/events/:id',
  validate(deleteSchema, 'query'),
  asyncHandler(async (req, res) => {
    const result = await eventService.remove({
      id: Number(req.params.id),
      user: req.user,
      permanent: req.query.type === 'permanent',
    });
    res.json({ success: true, data: result });
  }),
);

router.post(
  '/events/:id/restore',
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await eventService.restore(Number(req.params.id)) });
  }),
);

module.exports = router;
