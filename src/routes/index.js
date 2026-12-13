const express = require('express');
const rateLimit = require('express-rate-limit');
const Joi = require('joi');

const v = require('../validators');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadImage } = require('../middleware/upload');
const ApiError = require('../utils/ApiError');
const { ok } = require('../utils/helpers');

const auth = require('../controllers/auth.controller');
const events = require('../controllers/event.controller');
const regs = require('../controllers/registration.controller');
const notifications = require('../controllers/notification.controller');
const master = require('../controllers/master.controller');
const users = require('../controllers/user.controller');
const dashboard = require('../controllers/dashboard.controller');
const env = require('../config/env');
const emailQueue = require('../jobs/emailQueue');
const scheduler = require('../jobs/scheduler');

const router = express.Router();
const idParam = validate(Joi.object({ id: v.uuid.required() }), 'params');
const intIdParam = validate(Joi.object({ id: Joi.number().integer().required() }), 'params');
const STAFF = ['admin', 'organizer'];

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again in a few minutes.' },
});

// ---------- Health ----------
router.get('/health', (req, res) => ok(res, { status: 'ok', time: new Date().toISOString() }));

// ---------- Cron (Vercel Cron or any external scheduler) ----------
// Sends due reminders, completes finished events and drains the email queue.
router.get('/cron/tick', async (req, res, next) => {
  try {
    if (env.cronSecret && req.headers.authorization !== `Bearer ${env.cronSecret}`) throw ApiError.unauthorized('Invalid cron secret');
    await scheduler.sendReminders();
    await scheduler.completeFinishedEvents();
    await emailQueue.run();
    ok(res, { ranAt: new Date().toISOString() }, 'Cron tick complete');
  } catch (err) {
    next(err);
  }
});

// ---------- Auth ----------
router.post('/auth/register', authLimiter, validate(v.auth.register), auth.register);
router.post('/auth/login', authLimiter, validate(v.auth.login), auth.login);
router.post('/auth/forgot-password', authLimiter, validate(v.auth.forgotPassword), auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, validate(v.auth.resetPassword), auth.resetPassword);
router.get('/auth/me', authenticate, auth.me);
router.put('/auth/profile', authenticate, validate(v.auth.updateProfile), auth.updateProfile);
router.put('/auth/password', authenticate, validate(v.auth.changePassword), auth.changePassword);

// ---------- Public lookups ----------
router.get('/public/departments', master.publicDepartments);

// ---------- Uploads ----------
router.post('/uploads/image', authenticate, (req, res, next) =>
  uploadImage(req, res, (err) => {
    if (err) return next(err);
    if (!req.file) return next(ApiError.badRequest('No image received'));
    return ok(res, { url: `/uploads/${req.file.filename}` }, 'Image uploaded', 201);
  })
);

// ---------- Dashboard ----------
router.get('/dashboard', authenticate, dashboard.stats);

// ---------- Events ----------
router.get('/events', authenticate, validate(v.events.list, 'query'), events.list);
router.post('/events', authenticate, authorize(...STAFF), validate(v.events.create), events.create);
router.get('/events/:id', authenticate, idParam, events.getOne);
router.put('/events/:id', authenticate, authorize(...STAFF), idParam, validate(v.events.update), events.update);
router.patch('/events/:id/publish', authenticate, authorize(...STAFF), idParam, validate(v.events.publish), events.publish);
router.patch('/events/:id/cancel', authenticate, authorize(...STAFF), idParam, validate(v.events.cancel), events.cancel);
router.delete('/events/:id', authenticate, authorize(...STAFF), idParam, events.remove);

// registrations
router.post('/events/:id/register', authenticate, idParam, regs.register);
router.delete('/events/:id/register', authenticate, idParam, regs.cancelMine);
router.get('/registrations/me', authenticate, regs.mine);
router.get('/events/:id/attendees', authenticate, authorize(...STAFF), idParam, regs.attendees);
router.get('/events/:id/attendees/export', authenticate, authorize(...STAFF), idParam, regs.exportCsv);
router.post('/events/:id/check-in', authenticate, authorize(...STAFF), idParam, validate(v.events.checkIn), regs.checkIn);

// feedback
router.get('/events/:id/feedback', authenticate, idParam, regs.listFeedback);
router.post('/events/:id/feedback', authenticate, idParam, validate(v.events.feedback), regs.submitFeedback);

// ---------- Notifications ----------
router.get('/notifications', authenticate, validate(v.notifications.list, 'query'), notifications.list);
router.get('/notifications/unread-count', authenticate, notifications.unreadCount);
router.patch('/notifications/read-all', authenticate, notifications.markAllRead);
router.patch('/notifications/:id/read', authenticate, idParam, notifications.markRead);
router.delete('/notifications/:id', authenticate, idParam, notifications.remove);

// admin email log
router.get('/admin/email-logs', authenticate, authorize('admin'), validate(v.notifications.emailLogs, 'query'), notifications.emailLogs);
router.post('/admin/email-logs/retry-failed', authenticate, authorize('admin'), notifications.retryAllFailed);
router.get('/admin/email-logs/:id', authenticate, authorize('admin'), idParam, notifications.emailLogDetail);
router.post('/admin/email-logs/:id/retry', authenticate, authorize('admin'), idParam, notifications.retryEmail);

// announcements
router.get('/announcements', authenticate, authorize(...STAFF), notifications.listAnnouncements);
router.post('/announcements', authenticate, authorize('admin'), validate(v.notifications.announcement), notifications.createAnnouncement);

// ---------- Master data ----------
const masterRoutes = (path, ctrl, schema) => {
  router.get(`/${path}`, authenticate, ctrl.list);
  router.post(`/${path}`, authenticate, authorize('admin'), validate(schema), ctrl.create);
  router.put(`/${path}/:id`, authenticate, authorize('admin'), intIdParam, validate(schema), ctrl.update);
  router.delete(`/${path}/:id`, authenticate, authorize('admin'), intIdParam, ctrl.remove);
};
masterRoutes('categories', master.categories, v.master.category);
masterRoutes('venues', master.venues, v.master.venue);
masterRoutes('departments', master.departments, v.master.department);

// ---------- Users (admin) ----------
router.get('/users', authenticate, authorize('admin'), validate(v.users.list, 'query'), users.list);
router.post('/users', authenticate, authorize('admin'), validate(v.users.create), users.create);
router.patch('/users/:id', authenticate, authorize('admin'), idParam, validate(v.users.update), users.update);

module.exports = router;
