const { UniqueConstraintError, ValidationError, ForeignKeyConstraintError } = require('sequelize');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');

const notFound = (req, res, next) => next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let { message } = err;
  let { errors } = err;

  if (err instanceof UniqueConstraintError) {
    status = 409;
    errors = {};
    err.errors.forEach((e) => { errors[e.path] = `${e.path} already exists`; });
    message = 'A record with the same value already exists';
  } else if (err instanceof ValidationError) {
    status = 400;
    errors = {};
    err.errors.forEach((e) => { errors[e.path] = e.message; });
    message = 'Validation failed';
  } else if (err instanceof ForeignKeyConstraintError) {
    status = 409;
    message = 'This record is linked to other data and cannot be changed';
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be smaller than 3 MB' : err.message;
  }

  if (status >= 500) {
    console.error('[error]', err);
    if (env.isProd) message = 'Something went wrong. Please try again.';
  }

  res.status(status).json({ success: false, message, errors });
};

module.exports = { notFound, errorHandler };
