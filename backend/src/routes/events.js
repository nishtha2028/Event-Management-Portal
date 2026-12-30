const express = require('express');
const Joi = require('joi');
const { authenticate } = require('../middleware/auth');
const resolveTimezone = require('../middleware/timezone');
const validate = require('../middleware/validate');
const { uploadPhotos, removeFiles } = require('../middleware/upload');
const asyncHandler = require('../utils/asyncHandler');
const { badRequest } = require('../utils/errors');
const { isValidTimezone, toUtcDate } = require('../utils/time');
const eventService = require('../services/eventService');

const router = express.Router();

const tzRule = Joi.string().custom((v, helpers) => (isValidTimezone(v) ? v : helpers.error('any.invalid')), 'timezone')
  .messages({ 'any.invalid': 'timezone must be a valid IANA name, e.g. Asia/Kolkata' });

const createSchema = Joi.object({
  title: Joi.string().trim().min(3).max(200).required(),
  description: Joi.string().trim().min(10).max(5000).required(),
  categoryId: Joi.number().integer().positive().required(),
  // Local wall-clock time in `timezone` (e.g. 2026-12-31T18:30) or any ISO string with an offset/Z.
  publishAt: Joi.string().trim().required(),
  timezone: tzRule.optional(),
});

const listSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(10),
  categoryId: Joi.number().integer().positive().optional(),
  tz: Joi.string().optional(),
});

router.use(authenticate, resolveTimezone);

/** Run body validation, but delete already-uploaded files if it fails. */
const validateCreate = (req, res, next) =>
  validate(createSchema)(req, res, async (err) => {
    if (err) await removeFiles(req.files);
    next(err);
  });

router.post(
  '/',
  uploadPhotos,
  validateCreate,
  asyncHandler(async (req, res) => {
    const files = req.files || [];
    const timezone = req.body.timezone || req.timezone;
    const fail = async (field, message) => {
      await removeFiles(files);
      throw badRequest('Validation failed', [{ field, message }]);
    };

    if (files.length === 0) await fail('photos', 'Upload at least one photo');
    const publishAtUtc = toUtcDate(req.body.publishAt, timezone);
    if (!publishAtUtc) await fail('publishAt', 'publishAt must be a valid ISO date-time, e.g. 2026-12-31T18:30');

    const event = await eventService.create({
      user: req.user,
      data: { ...req.body, publishAtUtc },
      files,
      timezone,
    });
    res.status(201).json({ success: true, data: event });
  }),
);

// Only events whose publish time has passed are returned; times are rendered in the caller's time zone.
router.get(
  '/',
  validate(listSchema, 'query'),
  asyncHandler(async (req, res) => {
    const { items, pagination } = await eventService.listPublished({ ...req.query, timezone: req.timezone });
    res.json({ success: true, timezone: req.timezone, data: items, pagination });
  }),
);

// Owners can soft-delete their own events; admins can also pass ?permanent=true.
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const result = await eventService.remove({
      id: Number(req.params.id),
      user: req.user,
      permanent: req.query.permanent === 'true',
    });
    res.json({ success: true, data: result });
  }),
);

module.exports = router;
