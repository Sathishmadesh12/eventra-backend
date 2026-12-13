const { Op, QueryTypes } = require('sequelize');
const {
  sequelize, Event, Registration, User, Notification, Category, Venue,
} = require('../models');
const { asyncHandler, ok } = require('../utils/helpers');

const eventCard = {
  include: [
    { model: Category, as: 'category', attributes: ['id', 'name', 'color'] },
    { model: Venue, as: 'venue', attributes: ['id', 'name'] },
  ],
};

const registrationsByMonth = (organizerId) =>
  sequelize.query(
    `SELECT to_char(date_trunc('month', r.created_at), 'Mon') AS month,
            date_trunc('month', r.created_at) AS month_start,
            COUNT(*)::int AS registrations
       FROM registrations r
       JOIN events e ON e.id = r.event_id
      WHERE r.created_at >= date_trunc('month', NOW()) - INTERVAL '5 months'
        ${organizerId ? 'AND e.organizer_id = :organizerId' : ''}
      GROUP BY 1, 2
      ORDER BY 2`,
    { type: QueryTypes.SELECT, replacements: { organizerId } }
  );

const byCategory = (organizerId) =>
  sequelize.query(
    `SELECT c.name, c.color, COUNT(r.id)::int AS registrations, COUNT(DISTINCT e.id)::int AS events
       FROM categories c
       LEFT JOIN events e ON e.category_id = c.id ${organizerId ? 'AND e.organizer_id = :organizerId' : ''}
       LEFT JOIN registrations r ON r.event_id = e.id AND r.status IN ('confirmed','attended')
      GROUP BY c.id
      ORDER BY registrations DESC`,
    { type: QueryTypes.SELECT, replacements: { organizerId } }
  );

const fillMonths = (rows) => {
  const out = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = d.toLocaleString('en-US', { month: 'short' });
    const found = rows.find((r) => new Date(r.month_start).getMonth() === d.getMonth());
    out.push({ month: label, registrations: found ? found.registrations : 0 });
  }
  return out;
};

const adminStats = async () => {
  const [users, students, organizers, eventsByStatus, totalRegs, emailRows, upcoming, monthly, categories] = await Promise.all([
    User.count(),
    User.count({ where: { role: 'student' } }),
    User.count({ where: { role: 'organizer' } }),
    Event.findAll({ attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']], group: ['status'], raw: true }),
    Registration.count({ where: { status: { [Op.in]: ['confirmed', 'attended'] } } }),
    Notification.findAll({
      where: { sendEmail: true },
      attributes: ['emailStatus', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
      group: ['emailStatus'],
      raw: true,
    }),
    Event.findAll({ where: { status: 'published', startAt: { [Op.gte]: new Date() } }, ...eventCard, order: [['startAt', 'ASC']], limit: 5 }),
    registrationsByMonth(),
    byCategory(),
  ]);

  const events = { draft: 0, published: 0, cancelled: 0, completed: 0 };
  eventsByStatus.forEach((r) => { events[r.status] = Number(r.count); });
  const emails = { pending: 0, processing: 0, sent: 0, failed: 0 };
  emailRows.forEach((r) => { emails[r.emailStatus] = Number(r.count); });

  return {
    cards: { users, students, organizers, totalEvents: Object.values(events).reduce((a, b) => a + b, 0), registrations: totalRegs },
    events,
    emails,
    upcoming,
    monthly: fillMonths(monthly),
    categories,
  };
};

const organizerStats = async (userId) => {
  const myEventIds = (await Event.findAll({ where: { organizerId: userId }, attributes: ['id'], raw: true })).map((e) => e.id);
  const [upcoming, regs, attended, avg, monthly, categories, drafts] = await Promise.all([
    Event.findAll({
      where: { organizerId: userId, status: { [Op.in]: ['published', 'draft'] }, startAt: { [Op.gte]: new Date() } },
      ...eventCard,
      order: [['startAt', 'ASC']],
      limit: 5,
    }),
    Registration.count({ where: { eventId: myEventIds, status: { [Op.in]: ['confirmed', 'attended'] } } }),
    Registration.count({ where: { eventId: myEventIds, status: 'attended' } }),
    sequelize.query(
      'SELECT ROUND(AVG(f.rating)::numeric, 1) AS avg FROM feedback f JOIN events e ON e.id = f.event_id WHERE e.organizer_id = :userId',
      { type: QueryTypes.SELECT, replacements: { userId } }
    ),
    registrationsByMonth(userId),
    byCategory(userId),
    Event.count({ where: { organizerId: userId, status: 'draft' } }),
  ]);

  return {
    cards: {
      myEvents: myEventIds.length,
      registrations: regs,
      attended,
      averageRating: avg[0] && avg[0].avg ? Number(avg[0].avg) : null,
      drafts,
    },
    upcoming,
    monthly: fillMonths(monthly),
    categories: categories.filter((c) => c.events > 0),
  };
};

const studentStats = async (userId) => {
  const now = new Date();
  const [upcomingRegs, attended, totalRegs, unread, recommended] = await Promise.all([
    Registration.findAll({
      where: { userId, status: { [Op.in]: ['confirmed', 'waitlisted'] } },
      include: [{ model: Event, as: 'event', where: { startAt: { [Op.gte]: now }, status: 'published' }, ...eventCard }],
      order: [[{ model: Event, as: 'event' }, 'startAt', 'ASC']],
      limit: 5,
    }),
    Registration.count({ where: { userId, status: 'attended' } }),
    Registration.count({ where: { userId, status: { [Op.ne]: 'cancelled' } } }),
    Notification.count({ where: { userId, isRead: false } }),
    Event.findAll({
      where: {
        status: 'published',
        startAt: { [Op.gte]: now },
        id: { [Op.notIn]: sequelize.literal(`(SELECT event_id FROM registrations WHERE user_id = ${sequelize.escape(userId)})`) },
      },
      ...eventCard,
      attributes: {
        include: [[sequelize.literal(`(SELECT COUNT(*) FROM registrations r WHERE r.event_id = "Event"."id" AND r.status IN ('confirmed','attended'))::int`), 'registeredCount']],
      },
      order: [['isFeatured', 'DESC'], ['startAt', 'ASC']],
      limit: 4,
    }),
  ]);

  return {
    cards: { upcoming: upcomingRegs.length, attended, totalRegistrations: totalRegs, unread },
    upcoming: upcomingRegs,
    recommended,
  };
};

// GET /dashboard
const stats = asyncHandler(async (req, res) => {
  const { role, id } = req.user;
  let data;
  if (role === 'admin') data = await adminStats();
  else if (role === 'organizer') data = await organizerStats(id);
  else data = await studentStats(id);
  ok(res, { role, ...data });
});

module.exports = { stats };
