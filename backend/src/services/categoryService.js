const { Category, Event } = require('../models');
const { badRequest, notFound, conflict } = require('../utils/errors');

const loadAll = async () =>
  (await Category.findAll({ order: [['name', 'ASC']], raw: true }));

/** Flat rows -> nested tree: [{ id, name, parentId, children: [...] }] */
const buildTree = (rows) => {
  const byId = new Map(rows.map((r) => [r.id, { ...r, children: [] }]));
  const roots = [];
  byId.forEach((node) => {
    const parent = node.parentId && byId.get(node.parentId);
    (parent ? parent.children : roots).push(node);
  });
  return roots;
};

/** id -> "Music > Rock > Indie" */
const buildPathMap = (rows) => {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const cache = new Map();
  const pathOf = (id) => {
    if (cache.has(id)) return cache.get(id);
    const row = byId.get(id);
    const p = row.parentId && byId.has(row.parentId) ? `${pathOf(row.parentId)} > ${row.name}` : row.name;
    cache.set(id, p);
    return p;
  };
  rows.forEach((r) => pathOf(r.id));
  return cache;
};

/** The category itself plus every nested sub-category. */
const descendantIds = (rows, rootId) => {
  const childrenOf = new Map();
  rows.forEach((r) => {
    if (!childrenOf.has(r.parentId)) childrenOf.set(r.parentId, []);
    childrenOf.get(r.parentId).push(r.id);
  });
  const result = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop();
    result.push(id);
    stack.push(...(childrenOf.get(id) || []));
  }
  return result;
};

const create = async ({ name, parentId }) => {
  if (parentId) {
    const parent = await Category.findByPk(parentId);
    if (!parent) throw badRequest('Parent category does not exist');
  }
  // Sibling names must be unique (case-insensitive). SQL unique indexes ignore NULL parents,
  // so enforce it here for root level too.
  const siblings = await Category.findAll({
    where: { parentId: parentId || null },
    attributes: ['name'],
    raw: true,
  });
  if (siblings.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
    throw conflict(`A category named "${name}" already exists at this level`);
  }
  return Category.create({ name, parentId: parentId || null });
};

const remove = async (id) => {
  const category = await Category.findByPk(id);
  if (!category) throw notFound('Category not found');
  const [childCount, eventCount] = await Promise.all([
    Category.count({ where: { parentId: id } }),
    Event.count({ where: { categoryId: id }, paranoid: false }),
  ]);
  if (childCount) throw conflict('Delete or move its sub-categories first');
  if (eventCount) throw conflict('This category is used by events and cannot be deleted');
  await category.destroy();
};

module.exports = { loadAll, buildTree, buildPathMap, descendantIds, create, remove };
