const express = require('express');
const Joi = require('joi');
const { authenticate, requireAdmin } = require('../middleware/auth');
const validate = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const categoryService = require('../services/categoryService');

const router = express.Router();

const createSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required(),
  parentId: Joi.number().integer().positive().allow(null).optional(),
});

router.use(authenticate);

// Nested tree by default; ?flat=true returns a flat list with "A > B > C" paths (handy for dropdowns).
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rows = await categoryService.loadAll();
    if (req.query.flat === 'true') {
      const paths = categoryService.buildPathMap(rows);
      const data = rows
        .map((r) => ({ id: r.id, name: r.name, parentId: r.parentId, path: paths.get(r.id) }))
        .sort((a, b) => a.path.localeCompare(b.path));
      return res.json({ success: true, data });
    }
    return res.json({ success: true, data: categoryService.buildTree(rows) });
  }),
);

router.post(
  '/',
  requireAdmin,
  validate(createSchema),
  asyncHandler(async (req, res) => {
    const category = await categoryService.create(req.body);
    res.status(201).json({ success: true, data: category });
  }),
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    await categoryService.remove(Number(req.params.id));
    res.json({ success: true, message: 'Category deleted' });
  }),
);

module.exports = router;
