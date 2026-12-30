const { Op } = require('sequelize');
const { sequelize, Event, EventMedia, User, Category } = require('../models');
const categoryService = require('./categoryService');
const { describeInZone } = require('../utils/time');
const { removeFiles } = require('../middleware/upload');
const { notFound, forbidden, badRequest } = require('../utils/errors');

const mediaInclude = { model: EventMedia, as: 'media', attributes: ['id', 'fileName', 'originalName', 'mimeType', 'size'] };
const authorInclude = { model: User, as: 'author', attributes: ['id', 'name', 'username', 'email'] };
const categoryInclude = { model: Category, as: 'category', attributes: ['id', 'name', 'parentId'] };

const paginate = ({ page, limit }) => ({ limit, offset: (page - 1) * limit });

const meta = (count, { page, limit }) => ({
  total: count,
  page,
  limit,
  totalPages: Math.max(1, Math.ceil(count / limit)),
});

/** Shape an Event row for the API, rendering publish time in the caller's time zone. */
const serialize = (event, { timezone, pathMap, admin = false }) => {
  const when = describeInZone(event.publishAt, timezone);
  const isPublished = event.publishAt.getTime() <= Date.now();
  const out = {
    id: event.id,
    title: event.title,
    description: event.description,
    category: event.category
      ? { id: event.category.id, name: event.category.name, path: pathMap.get(event.category.id) }
      : null,
    media: event.media.map((m) => ({
      id: m.id,
      url: `/uploads/${m.fileName}`,
      originalName: m.originalName,
      mimeType: m.mimeType,
      size: m.size,
    })),
    publishAt: when.utc,
    publishAtLocal: when.local,
    publishAtDisplay: when.display,
    timezone: when.timezone,
    createdAt: event.createdAt,
    status: isPublished ? 'published' : 'not_published',
  };
  if (admin) {
    out.author = event.author
      ? { id: event.author.id, name: event.author.name, username: event.author.username, email: event.author.email }
      : null;
    out.deletedAt = event.deletedAt || null;
    if (event.deletedAt) out.status = 'deleted';
  } else {
    out.author = event.author ? { id: event.author.id, name: event.author.name } : null;
  }
  return out;
};

const create = async ({ user, data, files, timezone }) => {
  const category = await Category.findByPk(data.categoryId);
  if (!category) {
    await removeFiles(files);
    throw badRequest('Category does not exist', [{ field: 'categoryId', message: 'Category does not exist' }]);
  }
  try {
    const eventId = await sequelize.transaction(async (transaction) => {
      const event = await Event.create(
        {
          title: data.title,
          description: data.description,
          categoryId: category.id,
          userId: user.id,
          publishAt: data.publishAtUtc,
          createdTimezone: timezone,
        },
        { transaction },
      );
      await EventMedia.bulkCreate(
        files.map((f) => ({
          eventId: event.id,
          fileName: f.filename,
          originalName: f.originalname,
          mimeType: f.mimetype,
          size: f.size,
        })),
        { transaction },
      );
      return event.id;
    });
    return await getOne(eventId, { timezone, admin: false });
  } catch (err) {
    await removeFiles(files); // don't leave orphaned uploads behind
    throw err;
  }
};

const getOne = async (id, { timezone, admin }) => {
  const event = await Event.findByPk(id, { include: [mediaInclude, authorInclude, categoryInclude], paranoid: !admin });
  if (!event) throw notFound('Event not found');
  const pathMap = categoryService.buildPathMap(await categoryService.loadAll());
  return serialize(event, { timezone, pathMap, admin });
};

/** Public list: only events whose publish time has passed (and not deleted). */
const listPublished = async ({ timezone, page, limit, categoryId }) => {
  const where = { publishAt: { [Op.lte]: new Date() } };
  const categories = await categoryService.loadAll();
  if (categoryId) where.categoryId = { [Op.in]: categoryService.descendantIds(categories, categoryId) };

  const { rows, count } = await Event.findAndCountAll({
    where,
    include: [mediaInclude, authorInclude, categoryInclude],
    order: [['publishAt', 'DESC'], ['id', 'DESC']],
    distinct: true,
    ...paginate({ page, limit }),
  });
  const pathMap = categoryService.buildPathMap(categories);
  return { items: rows.map((e) => serialize(e, { timezone, pathMap })), pagination: meta(count, { page, limit }) };
};

/** Admin list with filter: all | published | not_published | deleted */
const listAdmin = async ({ timezone, page, limit, status }) => {
  const now = new Date();
  const where = {};
  let paranoid = true;
  if (status === 'published') where.publishAt = { [Op.lte]: now };
  if (status === 'not_published') where.publishAt = { [Op.gt]: now };
  if (status === 'deleted') {
    paranoid = false;
    where.deletedAt = { [Op.ne]: null };
  }

  const { rows, count } = await Event.findAndCountAll({
    where,
    paranoid,
    include: [mediaInclude, authorInclude, categoryInclude],
    order: [['publishAt', 'DESC'], ['id', 'DESC']],
    distinct: true,
    ...paginate({ page, limit }),
  });
  const pathMap = categoryService.buildPathMap(await categoryService.loadAll());
  return {
    items: rows.map((e) => serialize(e, { timezone, pathMap, admin: true })),
    pagination: meta(count, { page, limit }),
  };
};

/**
 * Delete an event.
 *  - temporary (default): soft delete, can be restored by an admin.
 *  - permanent: removes the row, its media rows and the files on disk (admin only).
 */
const remove = async ({ id, user, permanent }) => {
  const event = await Event.findByPk(id, { paranoid: false, include: [{ model: EventMedia, as: 'media' }] });
  if (!event) throw notFound('Event not found');

  const isAdmin = user.role === 'admin';
  if (!isAdmin && event.userId !== user.id) throw forbidden('You can only delete your own events');
  if (permanent && !isAdmin) throw forbidden('Only admins can delete permanently');

  if (permanent) {
    const files = event.media.map((m) => m.fileName);
    await sequelize.transaction(async (transaction) => {
      await EventMedia.destroy({ where: { eventId: event.id }, transaction });
      await event.destroy({ force: true, transaction });
    });
    await removeFiles(files);
    return { id: event.id, deleted: 'permanent' };
  }

  if (event.deletedAt) throw badRequest('Event is already deleted');
  await event.destroy();
  return { id: event.id, deleted: 'temporary' };
};

const restore = async (id) => {
  const event = await Event.findByPk(id, { paranoid: false });
  if (!event) throw notFound('Event not found');
  if (!event.deletedAt) throw badRequest('Event is not deleted');
  await event.restore();
  return { id: event.id, restored: true };
};

module.exports = { create, getOne, listPublished, listAdmin, remove, restore };
