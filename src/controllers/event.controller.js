const { Op, fn, col, literal } = require('sequelize');
const {
  sequelize, Event, Category, Venue, Department, User, Registration, Feedback,
} = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler, ok, paged } = require('../utils/helpers');
const { notify } = require('../services/notification.service');
const { formatDateTime } = require('../services/emailTemplates');

const baseInclude = [
  { model: Category, as: 'category', attributes: ['id', 'name', 'slug', 'color'] },
  { model: Venue, as: 'venue', attributes: ['id', 'name', 'building', 'capacity', 'imageUrl'] },
  { model: Department, as: 'department', attributes: ['id', 'name', 'code'] },
  { model: User, as: 'organizer', attributes: ['id', 'name', 'email', 'avatarUrl'] },
];

/** Attach seat counts computed in SQL (no N+1). */
const countAttributes = {
  include: [
    [literal(`(SELECT COUNT(*) FROM registrations r WHERE r.event_id = "Event"."id" AND r.status IN ('confirmed','attended'))::int`), 'registeredCount'],
    [literal(`(SELECT COUNT(*) FROM registrations r WHERE r.event_id = "Event"."id" AND r.status = 'waitlisted')::int`), 'waitlistCount'],
  ],
};

const canManage = (user, event) => user.role === 'admin' || event.organizerId === user.id;

const loadEvent = async (id, opts = {}) => {
  const event = await Event.findByPk(id, { include: baseInclude, attributes: countAttributes, ...opts });
  if (!event) throw ApiError.notFound('Event not found');
  return event;
};

// GET /events
const list = asyncHandler(async (req, res) => {
  const { search, categoryId, departmentId, status, when, mine, featured, sort, page, limit } = req.query;
  const { user } = req;
  const where = {};

  if (search) {
    where[Op.or] = [
      { title: { [Op.iLike]: `%${search}%` } },
      { summary: { [Op.iLike]: `%${search}%` } },
    ];
  }
  if (categoryId) where.categoryId = categoryId;
  if (departmentId) where.departmentId = departmentId;
  if (featured !== undefined) where.isFeatured = featured;
  if (when === 'upcoming') where.startAt = { [Op.gte]: new Date() };
  if (when === 'past') where.endAt = { [Op.lt]: new Date() };

  if (mine && user.role !== 'student') where.organizerId = user.id;

  // Students only ever see published / completed / cancelled events.
  if (user.role === 'student') {
    where.status = status && status !== 'all' && status !== 'draft' ? status : { [Op.ne]: 'draft' };
  } else if (status && status !== 'all') {
    where.status = status;
  } else if (user.role === 'organizer' && !mine) {
    where[Op.and] = [{ [Op.or]: [{ status: { [Op.ne]: 'draft' } }, { organizerId: user.id }] }];
  }

  const order = {
    startAt: [['startAt', 'ASC']],
    '-startAt': [['startAt', 'DESC']],
    createdAt: [['createdAt', 'ASC']],
    '-createdAt': [['createdAt', 'DESC']],
    title: [['title', 'ASC']],
  }[sort];

  const offset = (page - 1) * limit;
  const result = await Event.findAndCountAll({
    where,
    include: baseInclude,
    attributes: countAttributes,
    order,
    limit,
    offset,
    distinct: true,
  });

  ok(res, paged(result, { page, limit }));
});

// GET /events/:id
const getOne = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (event.status === 'draft' && !canManage(req.user, event)) throw ApiError.notFound('Event not found');

  const [myRegistration, myFeedback, ratingRow] = await Promise.all([
    Registration.findOne({ where: { eventId: event.id, userId: req.user.id } }),
    Feedback.findOne({ where: { eventId: event.id, userId: req.user.id } }),
    Feedback.findOne({
      where: { eventId: event.id },
      attributes: [[fn('AVG', col('rating')), 'avg'], [fn('COUNT', col('id')), 'count']],
      raw: true,
    }),
  ]);

  ok(res, {
    ...event.toJSON(),
    myRegistration,
    myFeedback,
    rating: { average: ratingRow && ratingRow.avg ? Number(Number(ratingRow.avg).toFixed(1)) : null, count: Number(ratingRow ? ratingRow.count : 0) },
    canManage: canManage(req.user, event),
  });
});

const ensureRefs = async ({ categoryId, venueId, capacity }) => {
  if (categoryId && !(await Category.findByPk(categoryId))) {
    throw ApiError.unprocessable('Invalid category', { categoryId: 'Select a valid category' });
  }
  if (venueId) {
    const venue = await Venue.findByPk(venueId);
    if (!venue || !venue.isActive) throw ApiError.unprocessable('Invalid venue', { venueId: 'Select an active venue' });
    if (capacity && capacity > venue.capacity) {
      throw ApiError.unprocessable('Capacity exceeds venue limit', {
        capacity: `${venue.name} can hold at most ${venue.capacity} people`,
      });
    }
  }
};

const announcePublished = async (event, { sendEmail }) => {
  const students = await User.findAll({ where: { role: 'student', isActive: true }, attributes: ['id'] });
  await notify({
    userIds: students.map((s) => s.id),
    type: 'event_published',
    title: `New event: ${event.title}`,
    message: `${event.summary} | ${formatDateTime(event.startAt)}`,
    link: `/events/${event.id}`,
    eventId: event.id,
    sendEmail,
    template: 'eventPublished',
    templateData: { event },
  });
};

// POST /events
const create = asyncHandler(async (req, res) => {
  const { publish, ...data } = req.body;
  await ensureRefs(data);

  const event = await Event.create({
    ...data,
    organizerId: req.user.id,
    status: publish ? 'published' : 'draft',
    publishedAt: publish ? new Date() : null,
    isFeatured: req.user.role === 'admin' ? Boolean(data.isFeatured) : false,
  });

  const full = await loadEvent(event.id);
  if (publish) await announcePublished(full, { sendEmail: false });

  ok(res, full, publish ? 'Event published' : 'Event saved as draft', 201);
});

// PUT /events/:id
const update = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (!canManage(req.user, event)) throw ApiError.forbidden();
  if (['cancelled', 'completed'].includes(event.status)) {
    throw ApiError.badRequest(`A ${event.status} event cannot be edited`);
  }

  const data = { ...req.body };
  if (req.user.role !== 'admin') delete data.isFeatured;
  await ensureRefs({ ...data, venueId: data.venueId || event.venueId, capacity: data.capacity || event.capacity });

  if (data.capacity && data.capacity < event.get('registeredCount')) {
    throw ApiError.unprocessable('Capacity too low', {
      capacity: `${event.get('registeredCount')} people are already registered`,
    });
  }

  // detect meaningful changes for attendees
  const changes = [];
  if (data.startAt && new Date(data.startAt).getTime() !== new Date(event.startAt).getTime()) changes.push('start time');
  if (data.endAt && new Date(data.endAt).getTime() !== new Date(event.endAt).getTime()) changes.push('end time');
  if (data.venueId && Number(data.venueId) !== event.venueId) changes.push('venue');

  await event.update(data);
  const full = await loadEvent(event.id);

  if (event.status === 'published' && changes.length) {
    const regs = await Registration.findAll({
      where: { eventId: event.id, status: { [Op.in]: ['confirmed', 'waitlisted'] } },
      attributes: ['userId'],
    });
    await notify({
      userIds: regs.map((r) => r.userId),
      type: 'event_updated',
      title: `Updated: ${full.title}`,
      message: `The ${changes.join(', ')} for this event changed. Now ${formatDateTime(full.startAt)} at ${full.venue.name}.`,
      link: `/events/${full.id}`,
      eventId: full.id,
      sendEmail: true,
      template: 'eventUpdated',
      templateData: { event: full, changes },
    });
  }

  ok(res, full, changes.length && event.status === 'published' ? 'Event updated and attendees notified' : 'Event updated');
});

// PATCH /events/:id/publish
const publish = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (!canManage(req.user, event)) throw ApiError.forbidden();
  if (event.status !== 'draft') throw ApiError.badRequest('Only draft events can be published');
  if (new Date(event.startAt) <= new Date()) throw ApiError.badRequest('Start time is in the past. Update the schedule first.');

  await event.update({ status: 'published', publishedAt: new Date() });
  if (req.body.notifyStudents) await announcePublished(event, { sendEmail: req.body.sendEmail });

  ok(res, await loadEvent(event.id), 'Event published');
});

// PATCH /events/:id/cancel
const cancel = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (!canManage(req.user, event)) throw ApiError.forbidden();
  if (event.status !== 'published' && event.status !== 'draft') {
    throw ApiError.badRequest(`A ${event.status} event cannot be cancelled`);
  }

  const affected = await sequelize.transaction(async (t) => {
    await event.update({ status: 'cancelled', cancellationReason: req.body.reason }, { transaction: t });
    const regs = await Registration.findAll({
      where: { eventId: event.id, status: { [Op.in]: ['confirmed', 'waitlisted'] } },
      transaction: t,
    });
    await Registration.update(
      { status: 'cancelled', cancelledAt: new Date() },
      { where: { id: regs.map((r) => r.id) }, transaction: t }
    );
    await notify(
      {
        userIds: regs.map((r) => r.userId),
        type: 'event_cancelled',
        title: `Cancelled: ${event.title}`,
        message: `This event has been cancelled. Reason: ${req.body.reason}`,
        link: `/events/${event.id}`,
        eventId: event.id,
        sendEmail: true,
        template: 'eventCancelled',
        templateData: { event: { ...event.toJSON(), cancellationReason: req.body.reason } },
      },
      { transaction: t }
    );
    return regs.length;
  });

  ok(res, await loadEvent(event.id), `Event cancelled. ${affected} attendee(s) notified.`);
});

// DELETE /events/:id
const remove = asyncHandler(async (req, res) => {
  const event = await Event.findByPk(req.params.id);
  if (!event) throw ApiError.notFound('Event not found');
  if (!canManage(req.user, event)) throw ApiError.forbidden();
  if (event.status !== 'draft' && req.user.role !== 'admin') {
    throw ApiError.badRequest('Only draft events can be deleted. Cancel the event instead.');
  }
  await event.destroy();
  ok(res, null, 'Event deleted');
});

module.exports = { list, getOne, create, update, publish, cancel, remove, loadEvent, canManage };
