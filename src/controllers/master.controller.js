const { literal } = require('sequelize');
const { Category, Venue, Department, Event } = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler, ok, slugify } = require('../utils/helpers');

/**
 * Small CRUD factory for lookup tables (categories, venues, departments).
 */
const crud = (Model, { label, order = [['name', 'ASC']], beforeSave = (d) => d, withEventCount = false }) => ({
  list: asyncHandler(async (req, res) => {
    const where = {};
    if (Model === Venue && req.query.active === 'true') where.isActive = true;
    const attributes = withEventCount
      ? {
          include: [
            [
              literal(`(SELECT COUNT(*) FROM events e WHERE e.${withEventCount} = "${Model.name}"."id")::int`),
              'eventCount',
            ],
          ],
        }
      : undefined;
    const items = await Model.findAll({ where, order, attributes });
    ok(res, items);
  }),

  create: asyncHandler(async (req, res) => {
    const item = await Model.create(beforeSave(req.body));
    ok(res, item, `${label} created`, 201);
  }),

  update: asyncHandler(async (req, res) => {
    const item = await Model.findByPk(req.params.id);
    if (!item) throw ApiError.notFound(`${label} not found`);
    await item.update(beforeSave(req.body));
    ok(res, item, `${label} updated`);
  }),

  remove: asyncHandler(async (req, res) => {
    const item = await Model.findByPk(req.params.id);
    if (!item) throw ApiError.notFound(`${label} not found`);
    const fk = { Category: 'categoryId', Venue: 'venueId', Department: 'departmentId' }[Model.name];
    const inUse = await Event.count({ where: { [fk]: item.id } });
    if (inUse) throw ApiError.conflict(`${label} is used by ${inUse} event(s) and cannot be deleted`);
    await item.destroy();
    ok(res, null, `${label} deleted`);
  }),
});

const categories = crud(Category, {
  label: 'Category',
  beforeSave: (d) => ({ ...d, slug: slugify(d.name) }),
  withEventCount: 'category_id',
});
const venues = crud(Venue, { label: 'Venue', withEventCount: 'venue_id' });
const departments = crud(Department, { label: 'Department', order: [['code', 'ASC']] });

// Public list of departments used on the registration page
const publicDepartments = asyncHandler(async (req, res) => {
  const items = await Department.findAll({ attributes: ['id', 'name', 'code'], order: [['name', 'ASC']] });
  ok(res, items);
});

module.exports = { categories, venues, departments, publicDepartments };
