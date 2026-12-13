const { Op } = require('sequelize');
const {
  sequelize, Event, Registration, User, Department, Category, Venue, Feedback,
} = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler, ok, paged, generateTicketCode } = require('../utils/helpers');
const { notify } = require('../services/notification.service');
const { loadEvent, canManage } = require('./event.controller');

const ACTIVE = ['confirmed', 'attended'];

// POST /events/:id/register
const register = asyncHandler(async (req, res) => {
  if (req.user.role !== 'student') throw ApiError.forbidden('Only students can register for events');

  const result = await sequelize.transaction(async (t) => {
    // Lock the event row so two students cannot take the last seat at the same time.
    const event = await Event.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!event) throw ApiError.notFound('Event not found');
    if (event.status !== 'published') throw ApiError.badRequest('Registrations are not open for this event');

    const deadline = event.registrationDeadline || event.startAt;
    if (new Date(deadline) < new Date()) throw ApiError.badRequest('Registration deadline has passed');

    let registration = await Registration.findOne({ where: { eventId: event.id, userId: req.user.id }, transaction: t });
    if (registration && registration.status !== 'cancelled') {
      throw ApiError.conflict('You have already registered for this event');
    }

    const taken = await Registration.count({ where: { eventId: event.id, status: { [Op.in]: ACTIVE } }, transaction: t });
    const status = taken >= event.capacity ? 'waitlisted' : 'confirmed';

    if (registration) {
      await registration.update({ status, cancelledAt: null, ticketCode: generateTicketCode() }, { transaction: t });
    } else {
      registration = await Registration.create(
        { eventId: event.id, userId: req.user.id, status, ticketCode: generateTicketCode() },
        { transaction: t }
      );
    }

    const venue = await Venue.findByPk(event.venueId, { transaction: t });
    const eventForMail = { ...event.toJSON(), venue };

    await notify(
      status === 'confirmed'
        ? {
            userIds: [req.user.id],
            type: 'registration',
            title: `Registered: ${event.title}`,
            message: `Your seat is confirmed. Ticket code ${registration.ticketCode}.`,
            link: `/events/${event.id}`,
            eventId: event.id,
            sendEmail: true,
            template: 'registrationConfirmed',
            templateData: { event: eventForMail, registration },
          }
        : {
            userIds: [req.user.id],
            type: 'waitlist',
            title: `Waitlisted: ${event.title}`,
            message: 'The event is full. You will be notified if a seat opens up.',
            link: `/events/${event.id}`,
            eventId: event.id,
            sendEmail: true,
            template: 'waitlisted',
            templateData: { event: eventForMail },
          },
      { transaction: t }
    );

    // in-app heads up for the organizer
    await notify(
      {
        userIds: [event.organizerId],
        type: 'registration',
        title: `New registration: ${event.title}`,
        message: `${req.user.name} ${status === 'confirmed' ? 'registered' : 'joined the waitlist'}.`,
        link: `/manage/events/${event.id}/attendees`,
        eventId: event.id,
      },
      { transaction: t }
    );

    return registration;
  });

  ok(
    res,
    result,
    result.status === 'confirmed' ? 'Registration confirmed. Check your email for the ticket.' : 'Event is full. You have been added to the waitlist.',
    201
  );
});

// DELETE /events/:id/register
const cancelMine = asyncHandler(async (req, res) => {
  await sequelize.transaction(async (t) => {
    const event = await Event.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!event) throw ApiError.notFound('Event not found');
    if (new Date(event.startAt) < new Date()) throw ApiError.badRequest('You cannot cancel after the event has started');

    const registration = await Registration.findOne({
      where: { eventId: event.id, userId: req.user.id, status: { [Op.in]: ['confirmed', 'waitlisted'] } },
      transaction: t,
    });
    if (!registration) throw ApiError.notFound('You are not registered for this event');

    const wasConfirmed = registration.status === 'confirmed';
    await registration.update({ status: 'cancelled', cancelledAt: new Date() }, { transaction: t });

    // Promote the first person on the waitlist.
    if (wasConfirmed) {
      const next = await Registration.findOne({
        where: { eventId: event.id, status: 'waitlisted' },
        order: [['createdAt', 'ASC']],
        transaction: t,
      });
      if (next) {
        await next.update({ status: 'confirmed' }, { transaction: t });
        const venue = await Venue.findByPk(event.venueId, { transaction: t });
        await notify(
          {
            userIds: [next.userId],
            type: 'registration',
            title: `Seat confirmed: ${event.title}`,
            message: `A seat opened up and your registration is now confirmed. Ticket ${next.ticketCode}.`,
            link: `/events/${event.id}`,
            eventId: event.id,
            sendEmail: true,
            template: 'promotedFromWaitlist',
            templateData: { event: { ...event.toJSON(), venue }, registration: next },
          },
          { transaction: t }
        );
      }
    }
  });

  ok(res, null, 'Your registration has been cancelled');
});

// GET /registrations/me
const mine = asyncHandler(async (req, res) => {
  const { status = 'all', page = 1, limit = 20 } = req.query;
  const where = { userId: req.user.id };
  if (status !== 'all') where.status = status;

  const result = await Registration.findAndCountAll({
    where,
    include: [
      {
        model: Event,
        as: 'event',
        include: [
          { model: Category, as: 'category', attributes: ['id', 'name', 'color'] },
          { model: Venue, as: 'venue', attributes: ['id', 'name', 'building'] },
        ],
      },
    ],
    order: [[{ model: Event, as: 'event' }, 'startAt', 'DESC']],
    limit: Number(limit),
    offset: (Number(page) - 1) * Number(limit),
  });

  ok(res, paged(result, { page: Number(page), limit: Number(limit) }));
});

// GET /events/:id/attendees
const attendees = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (!canManage(req.user, event)) throw ApiError.forbidden();

  const { status = 'all', search = '' } = req.query;
  const where = { eventId: event.id };
  if (status !== 'all') where.status = status;

  const userWhere = search
    ? {
        [Op.or]: [
          { name: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
          { rollNumber: { [Op.iLike]: `%${search}%` } },
        ],
      }
    : undefined;

  const items = await Registration.findAll({
    where,
    include: [
      {
        model: User,
        as: 'user',
        where: userWhere,
        attributes: ['id', 'name', 'email', 'rollNumber', 'phone', 'year', 'avatarUrl'],
        include: [{ model: Department, as: 'department', attributes: ['code'] }],
      },
    ],
    order: [['createdAt', 'ASC']],
  });

  const summary = await Registration.findAll({
    where: { eventId: event.id },
    attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
    group: ['status'],
    raw: true,
  });

  ok(res, {
    event,
    items,
    summary: summary.reduce((acc, r) => ({ ...acc, [r.status]: Number(r.count) }), {}),
  });
});

// GET /events/:id/attendees/export  (CSV)
const exportCsv = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (!canManage(req.user, event)) throw ApiError.forbidden();

  const items = await Registration.findAll({
    where: { eventId: event.id },
    include: [{ model: User, as: 'user', include: [{ model: Department, as: 'department' }] }],
    order: [['createdAt', 'ASC']],
  });

  const q = (v) => `"${String(v === null || v === undefined ? '' : v).replace(/"/g, '""')}"`;
  const lines = [
    ['Ticket', 'Name', 'Email', 'Roll No', 'Department', 'Year', 'Phone', 'Status', 'Registered At', 'Checked In At'].map(q).join(','),
    ...items.map((r) =>
      [
        r.ticketCode, r.user.name, r.user.email, r.user.rollNumber, r.user.department ? r.user.department.code : '',
        r.user.year, r.user.phone, r.status, r.createdAt.toISOString(), r.checkedInAt ? r.checkedInAt.toISOString() : '',
      ].map(q).join(',')
    ),
  ];

  const filename = `${event.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-attendees.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`﻿${lines.join('\n')}`);
});

// POST /events/:id/check-in
const checkIn = asyncHandler(async (req, res) => {
  const event = await loadEvent(req.params.id);
  if (!canManage(req.user, event)) throw ApiError.forbidden();

  const registration = await Registration.findOne({
    where: { eventId: event.id, ticketCode: req.body.ticketCode },
    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'rollNumber'] }],
  });
  if (!registration) throw ApiError.notFound('No registration found with this ticket code');
  if (registration.status === 'attended') throw ApiError.conflict(`${registration.user.name} is already checked in`);
  if (registration.status !== 'confirmed') throw ApiError.badRequest(`Ticket is ${registration.status}, not confirmed`);

  await registration.update({ status: 'attended', checkedInAt: new Date() });
  ok(res, registration, `${registration.user.name} checked in`);
});

// POST /events/:id/feedback
const submitFeedback = asyncHandler(async (req, res) => {
  const event = await Event.findByPk(req.params.id);
  if (!event) throw ApiError.notFound('Event not found');
  if (new Date(event.startAt) > new Date()) throw ApiError.badRequest('Feedback opens once the event has started');

  const reg = await Registration.findOne({
    where: { eventId: event.id, userId: req.user.id, status: { [Op.in]: ACTIVE } },
  });
  if (!reg) throw ApiError.forbidden('Only registered attendees can leave feedback');

  const [feedback, created] = await Feedback.findOrCreate({
    where: { eventId: event.id, userId: req.user.id },
    defaults: { rating: req.body.rating, comment: req.body.comment },
  });
  if (!created) await feedback.update(req.body);

  ok(res, feedback, created ? 'Thanks for your feedback' : 'Feedback updated', created ? 201 : 200);
});

// GET /events/:id/feedback
const listFeedback = asyncHandler(async (req, res) => {
  const items = await Feedback.findAll({
    where: { eventId: req.params.id },
    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatarUrl'] }],
    order: [['createdAt', 'DESC']],
    limit: 50,
  });
  ok(res, items);
});

module.exports = { register, cancelMine, mine, attendees, exportCsv, checkIn, submitFeedback, listFeedback };
