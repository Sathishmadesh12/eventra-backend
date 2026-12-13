const Joi = require('joi');

const password = Joi.string()
  .min(8)
  .max(64)
  .pattern(/[A-Z]/, 'uppercase')
  .pattern(/[a-z]/, 'lowercase')
  .pattern(/[0-9]/, 'number')
  .messages({
    'string.pattern.name': 'Password must contain at least one {#name} character',
    'string.min': 'Password must be at least 8 characters',
  });

const phone = Joi.string().pattern(/^[6-9]\d{9}$/).allow('', null).messages({
  'string.pattern.base': 'Enter a valid 10 digit mobile number',
});

const uuid = Joi.string().guid({ version: ['uuidv4'] });

// ---------------- Auth ----------------
const auth = {
  register: Joi.object({
    name: Joi.string().trim().min(3).max(120).required(),
    email: Joi.string().trim().email().required(),
    password: password.required(),
    rollNumber: Joi.string().trim().uppercase().max(40).required(),
    departmentId: Joi.number().integer().required(),
    year: Joi.number().integer().min(1).max(5).required(),
    phone,
  }),
  login: Joi.object({
    email: Joi.string().trim().email().required(),
    password: Joi.string().required(),
  }),
  forgotPassword: Joi.object({ email: Joi.string().trim().email().required() }),
  resetPassword: Joi.object({
    token: Joi.string().required(),
    password: password.required(),
  }),
  updateProfile: Joi.object({
    name: Joi.string().trim().min(3).max(120),
    phone,
    bio: Joi.string().trim().max(300).allow('', null),
    departmentId: Joi.number().integer().allow(null),
    year: Joi.number().integer().min(1).max(5).allow(null),
    avatarUrl: Joi.string().max(255).allow('', null),
    emailNotifications: Joi.boolean(),
  }),
  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: password.required().invalid(Joi.ref('currentPassword')).messages({
      'any.invalid': 'New password must be different from the current password',
    }),
  }),
};

// ---------------- Events ----------------
const eventBase = {
  title: Joi.string().trim().min(5).max(160),
  summary: Joi.string().trim().min(20).max(280),
  description: Joi.string().trim().min(50).max(10000),
  categoryId: Joi.number().integer(),
  venueId: Joi.number().integer(),
  departmentId: Joi.number().integer().allow(null),
  startAt: Joi.date().iso(),
  endAt: Joi.date().iso().greater(Joi.ref('startAt')).messages({ 'date.greater': 'End time must be after start time' }),
  registrationDeadline: Joi.date().iso().allow(null).max(Joi.ref('startAt')).messages({
    'date.max': 'Registration deadline must be before the event starts',
  }),
  capacity: Joi.number().integer().min(1).max(10000),
  bannerUrl: Joi.string().max(255).allow('', null),
  tags: Joi.array().items(Joi.string().trim().max(30)).max(8).default([]),
  isFeatured: Joi.boolean(),
};

const events = {
  create: Joi.object({
    ...eventBase,
    title: eventBase.title.required(),
    summary: eventBase.summary.required(),
    description: eventBase.description.required(),
    categoryId: eventBase.categoryId.required(),
    venueId: eventBase.venueId.required(),
    startAt: eventBase.startAt.greater('now').required().messages({ 'date.greater': 'Start time must be in the future' }),
    endAt: eventBase.endAt.required(),
    capacity: eventBase.capacity.required(),
    publish: Joi.boolean().default(false),
  }),
  update: Joi.object(eventBase).min(1),
  list: Joi.object({
    search: Joi.string().trim().allow(''),
    categoryId: Joi.number().integer(),
    departmentId: Joi.number().integer(),
    status: Joi.string().valid('draft', 'published', 'cancelled', 'completed', 'all'),
    when: Joi.string().valid('upcoming', 'past', 'all').default('all'),
    mine: Joi.boolean().default(false),
    featured: Joi.boolean(),
    sort: Joi.string().valid('startAt', '-startAt', 'createdAt', '-createdAt', 'title').default('startAt'),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(12),
  }),
  cancel: Joi.object({ reason: Joi.string().trim().min(10).max(300).required() }),
  publish: Joi.object({ notifyStudents: Joi.boolean().default(true), sendEmail: Joi.boolean().default(false) }),
  checkIn: Joi.object({ ticketCode: Joi.string().trim().uppercase().required() }),
  feedback: Joi.object({
    rating: Joi.number().integer().min(1).max(5).required(),
    comment: Joi.string().trim().max(1000).allow('', null),
  }),
};

// ---------------- Master data ----------------
const master = {
  category: Joi.object({
    name: Joi.string().trim().min(2).max(80).required(),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).required().messages({ 'string.pattern.base': 'Use a hex color like #2547D0' }),
    description: Joi.string().trim().max(255).allow('', null),
  }),
  venue: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    building: Joi.string().trim().max(120).allow('', null),
    capacity: Joi.number().integer().min(1).max(20000).required(),
    imageUrl: Joi.string().max(255).allow('', null),
    facilities: Joi.array().items(Joi.string().trim().max(40)).max(15).default([]),
    isActive: Joi.boolean().default(true),
  }),
  department: Joi.object({
    name: Joi.string().trim().min(2).max(120).required(),
    code: Joi.string().trim().uppercase().min(2).max(12).required(),
    hodName: Joi.string().trim().max(120).allow('', null),
  }),
};

// ---------------- Users (admin) ----------------
const users = {
  list: Joi.object({
    search: Joi.string().trim().allow(''),
    role: Joi.string().valid('admin', 'organizer', 'student', ''),
    status: Joi.string().valid('active', 'inactive', ''),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
  }),
  create: Joi.object({
    name: Joi.string().trim().min(3).max(120).required(),
    email: Joi.string().trim().email().required(),
    password: password.required(),
    role: Joi.string().valid('admin', 'organizer', 'student').required(),
    departmentId: Joi.number().integer().allow(null),
    phone,
  }),
  update: Joi.object({
    role: Joi.string().valid('admin', 'organizer', 'student'),
    isActive: Joi.boolean(),
    departmentId: Joi.number().integer().allow(null),
  }).min(1),
};

// ---------------- Notifications ----------------
const notifications = {
  list: Joi.object({
    filter: Joi.string().valid('all', 'unread').default('all'),
    type: Joi.string().allow(''),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(15),
  }),
  emailLogs: Joi.object({
    status: Joi.string().valid('pending', 'processing', 'sent', 'failed', '').allow(''),
    search: Joi.string().trim().allow(''),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(15),
  }),
  announcement: Joi.object({
    title: Joi.string().trim().min(5).max(160).required(),
    message: Joi.string().trim().min(20).max(5000).required(),
    audience: Joi.string().valid('all', 'students', 'organizers', 'department').required(),
    departmentId: Joi.when('audience', {
      is: 'department',
      then: Joi.number().integer().required(),
      otherwise: Joi.any().strip(),
    }),
    priority: Joi.string().valid('normal', 'important', 'urgent').default('normal'),
    sendEmail: Joi.boolean().default(false),
  }),
};

module.exports = { auth, events, master, users, notifications, uuid };
