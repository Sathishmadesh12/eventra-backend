const { Op, fn, col } = require('sequelize');
const { Notification, Announcement, User, Department } = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler, ok, paged } = require('../utils/helpers');
const { notify } = require('../services/notification.service');
const emailQueue = require('../jobs/emailQueue');

const PUBLIC_FIELDS = ['id', 'type', 'title', 'message', 'link', 'isRead', 'readAt', 'emailStatus', 'createdAt', 'eventId'];

// GET /notifications
const list = asyncHandler(async (req, res) => {
  const { filter, type, page, limit } = req.query;
  const where = { userId: req.user.id };
  if (filter === 'unread') where.isRead = false;
  if (type) where.type = type;

  const result = await Notification.findAndCountAll({
    where,
    attributes: PUBLIC_FIELDS,
    order: [['createdAt', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });
  ok(res, paged(result, { page, limit }));
});

// GET /notifications/unread-count
const unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.count({ where: { userId: req.user.id, isRead: false } });
  ok(res, { count });
});

// PATCH /notifications/:id/read
const markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOne({ where: { id: req.params.id, userId: req.user.id } });
  if (!n) throw ApiError.notFound('Notification not found');
  if (!n.isRead) await n.update({ isRead: true, readAt: new Date() });
  ok(res, { id: n.id, isRead: true });
});

// PATCH /notifications/read-all
const markAllRead = asyncHandler(async (req, res) => {
  const [count] = await Notification.update(
    { isRead: true, readAt: new Date() },
    { where: { userId: req.user.id, isRead: false } }
  );
  ok(res, { count }, `${count} notification(s) marked as read`);
});

// DELETE /notifications/:id
const remove = asyncHandler(async (req, res) => {
  const deleted = await Notification.destroy({ where: { id: req.params.id, userId: req.user.id } });
  if (!deleted) throw ApiError.notFound('Notification not found');
  ok(res, null, 'Notification removed');
});

// ---------------- Admin: email delivery log ----------------

// GET /notifications/admin/email-logs
const emailLogs = asyncHandler(async (req, res) => {
  const { status, search, page, limit } = req.query;
  const where = { sendEmail: true };
  if (status) where.emailStatus = status;
  if (search) {
    where[Op.or] = [
      { emailTo: { [Op.iLike]: `%${search}%` } },
      { emailSubject: { [Op.iLike]: `%${search}%` } },
    ];
  }

  const result = await Notification.findAndCountAll({
    where,
    attributes: [
      'id', 'type', 'emailTo', 'emailSubject', 'emailStatus', 'emailAttempts', 'emailLastError',
      'emailSentAt', 'emailNextAttemptAt', 'createdAt',
    ],
    include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
    order: [['createdAt', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });

  const statsRows = await Notification.findAll({
    where: { sendEmail: true },
    attributes: ['emailStatus', [fn('COUNT', col('id')), 'count']],
    group: ['emailStatus'],
    raw: true,
  });
  const stats = { pending: 0, processing: 0, sent: 0, failed: 0 };
  statsRows.forEach((r) => { stats[r.emailStatus] = Number(r.count); });

  ok(res, { ...paged(result, { page, limit }), stats });
});

// GET /notifications/admin/email-logs/:id  (includes rendered HTML preview)
const emailLogDetail = asyncHandler(async (req, res) => {
  const n = await Notification.findOne({
    where: { id: req.params.id, sendEmail: true },
    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
  });
  if (!n) throw ApiError.notFound('Email not found');
  ok(res, n);
});

// POST /notifications/admin/email-logs/:id/retry
const retryEmail = asyncHandler(async (req, res) => {
  const n = await Notification.findOne({ where: { id: req.params.id, sendEmail: true } });
  if (!n) throw ApiError.notFound('Email not found');
  if (n.emailStatus !== 'failed') throw ApiError.badRequest('Only failed emails can be retried');

  await n.update({ emailStatus: 'pending', emailAttempts: 0, emailNextAttemptAt: null });
  emailQueue.kick();
  ok(res, { id: n.id, emailStatus: 'pending' }, 'Email queued for retry');
});

// POST /notifications/admin/email-logs/retry-failed
const retryAllFailed = asyncHandler(async (req, res) => {
  const [count] = await Notification.update(
    { emailStatus: 'pending', emailAttempts: 0, emailNextAttemptAt: null },
    { where: { sendEmail: true, emailStatus: 'failed' } }
  );
  emailQueue.kick();
  ok(res, { count }, `${count} email(s) queued for retry`);
});

// ---------------- Announcements ----------------

// POST /announcements
const createAnnouncement = asyncHandler(async (req, res) => {
  const { audience, departmentId } = req.body;

  const userWhere = { isActive: true };
  if (audience === 'students') userWhere.role = 'student';
  if (audience === 'organizers') userWhere.role = 'organizer';
  if (audience === 'department') {
    if (!(await Department.findByPk(departmentId))) {
      throw ApiError.unprocessable('Invalid department', { departmentId: 'Select a valid department' });
    }
    userWhere.departmentId = departmentId;
  }
  userWhere.id = { [Op.ne]: req.user.id };

  const recipients = await User.findAll({ where: userWhere, attributes: ['id'] });
  if (!recipients.length) throw ApiError.unprocessable('No recipients match this audience', { audience: 'No users in this audience' });

  const announcement = await Announcement.create({
    ...req.body,
    createdById: req.user.id,
    recipientsCount: recipients.length,
  });

  await notify({
    userIds: recipients.map((r) => r.id),
    type: 'announcement',
    title: announcement.title,
    message: announcement.message,
    link: '/notifications',
    announcementId: announcement.id,
    metadata: { priority: announcement.priority },
    sendEmail: announcement.sendEmail,
    template: 'announcement',
    templateData: { announcement },
  });

  ok(res, announcement, `Announcement sent to ${recipients.length} user(s)`, 201);
});

// GET /announcements
const listAnnouncements = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Math.min(Number(req.query.limit) || 10, 50);
  const result = await Announcement.findAndCountAll({
    include: [
      { model: User, as: 'createdBy', attributes: ['id', 'name'] },
      { model: Department, as: 'department', attributes: ['id', 'code', 'name'] },
    ],
    order: [['createdAt', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });
  ok(res, paged(result, { page, limit }));
});

module.exports = {
  list, unreadCount, markRead, markAllRead, remove,
  emailLogs, emailLogDetail, retryEmail, retryAllFailed,
  createAnnouncement, listAnnouncements,
};
