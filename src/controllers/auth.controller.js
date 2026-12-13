const crypto = require('crypto');
const { Op } = require('sequelize');
const env = require('../config/env');
const { User, Department } = require('../models');
const ApiError = require('../utils/ApiError');
const { asyncHandler, ok, hashToken } = require('../utils/helpers');
const { signToken } = require('../middleware/auth');
const { notify } = require('../services/notification.service');

const withDepartment = { include: [{ model: Department, as: 'department', attributes: ['id', 'name', 'code'] }] };

const register = asyncHandler(async (req, res) => {
  const exists = await User.findOne({ where: { email: req.body.email.toLowerCase() } });
  if (exists) throw ApiError.conflict('An account with this email already exists', { email: 'Email is already registered' });

  const dept = await Department.findByPk(req.body.departmentId);
  if (!dept) throw ApiError.unprocessable('Invalid department', { departmentId: 'Select a valid department' });

  const user = await User.create({ ...req.body, role: 'student' });

  await notify({
    userIds: [user.id],
    type: 'account',
    title: 'Welcome to Eventra',
    message: 'Your account has been created. Explore upcoming events and register in one click.',
    link: '/events',
    sendEmail: true,
    template: 'welcome',
  });

  const fresh = await User.findByPk(user.id, withDepartment);
  ok(res, { token: signToken(user), user: fresh }, 'Account created successfully', 201);
});

const login = asyncHandler(async (req, res) => {
  const user = await User.scope('withSecrets').findOne({ where: { email: req.body.email.toLowerCase() } });
  if (!user || !(await user.comparePassword(req.body.password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) throw ApiError.forbidden('Your account has been disabled. Contact the administrator.');

  await user.update({ lastLoginAt: new Date() });
  const fresh = await User.findByPk(user.id, withDepartment);
  ok(res, { token: signToken(user), user: fresh }, 'Signed in successfully');
});

const me = asyncHandler(async (req, res) => {
  const user = await User.findByPk(req.user.id, withDepartment);
  ok(res, user);
});

const updateProfile = asyncHandler(async (req, res) => {
  await req.user.update(req.body);
  const user = await User.findByPk(req.user.id, withDepartment);
  ok(res, user, 'Profile updated');
});

const changePassword = asyncHandler(async (req, res) => {
  const user = await User.scope('withSecrets').findByPk(req.user.id);
  if (!(await user.comparePassword(req.body.currentPassword))) {
    throw ApiError.unprocessable('Current password is incorrect', { currentPassword: 'Current password is incorrect' });
  }
  user.password = req.body.newPassword;
  await user.save();

  await notify({
    userIds: [user.id],
    type: 'account',
    title: 'Password changed',
    message: 'Your password was changed successfully. If this was not you, reset your password immediately.',
  });
  ok(res, null, 'Password updated');
});

const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ where: { email: req.body.email.toLowerCase(), isActive: true } });

  // Always respond the same way so that emails cannot be enumerated.
  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    await User.update(
      { resetPasswordToken: hashToken(rawToken), resetPasswordExpires: new Date(Date.now() + 30 * 60 * 1000) },
      { where: { id: user.id } }
    );
    const resetUrl = `${env.clientUrl}/reset-password?token=${rawToken}`;
    await notify({
      userIds: [user.id],
      type: 'account',
      title: 'Password reset requested',
      message: 'A password reset link was sent to your email address.',
      sendEmail: true,
      forceEmail: true,
      template: 'passwordReset',
      templateData: { resetUrl },
    });
  }
  ok(res, null, 'If an account exists for this email, a reset link has been sent.');
});

const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.scope('withSecrets').findOne({
    where: { resetPasswordToken: hashToken(req.body.token), resetPasswordExpires: { [Op.gt]: new Date() } },
  });
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired. Request a new one.');

  user.password = req.body.password;
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  await user.save();
  ok(res, null, 'Password reset successfully. You can now sign in.');
});

module.exports = { register, login, me, updateProfile, changePassword, forgotPassword, resetPassword };
