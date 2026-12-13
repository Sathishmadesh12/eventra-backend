const { Op } = require('sequelize');
const { User, Department } = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler, ok, paged } = require('../utils/helpers');
const { notify } = require('../services/notification.service');

const include = [{ model: Department, as: 'department', attributes: ['id', 'name', 'code'] }];

// GET /users
const list = asyncHandler(async (req, res) => {
  const { search, role, status, page, limit } = req.query;
  const where = {};
  if (search) {
    where[Op.or] = [
      { name: { [Op.iLike]: `%${search}%` } },
      { email: { [Op.iLike]: `%${search}%` } },
      { rollNumber: { [Op.iLike]: `%${search}%` } },
    ];
  }
  if (role) where.role = role;
  if (status) where.isActive = status === 'active';

  const result = await User.findAndCountAll({
    where,
    include,
    order: [['createdAt', 'DESC']],
    limit,
    offset: (page - 1) * limit,
  });
  ok(res, paged(result, { page, limit }));
});

// POST /users  (admin creates organizers / admins)
const create = asyncHandler(async (req, res) => {
  const exists = await User.findOne({ where: { email: req.body.email.toLowerCase() } });
  if (exists) throw ApiError.conflict('Email already registered', { email: 'Email is already registered' });
  const user = await User.create(req.body);

  await notify({
    userIds: [user.id],
    type: 'account',
    title: 'Your account was created',
    message: `An administrator created an ${user.role} account for you.`,
    link: '/profile',
    sendEmail: true,
    template: 'welcome',
  });

  ok(res, await User.findByPk(user.id, { include }), 'User created', 201);
});

// PATCH /users/:id
const update = asyncHandler(async (req, res) => {
  const user = await User.findByPk(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.id === req.user.id && (req.body.role || req.body.isActive === false)) {
    throw ApiError.badRequest('You cannot change your own role or disable your own account');
  }

  const roleChanged = req.body.role && req.body.role !== user.role;
  await user.update(req.body);

  if (roleChanged) {
    await notify({
      userIds: [user.id],
      type: 'account',
      title: 'Your role was updated',
      message: `Your account role is now "${user.role}". Sign in again to see the new options.`,
    });
  }

  ok(res, await User.findByPk(user.id, { include }), 'User updated');
});

module.exports = { list, create, update };
