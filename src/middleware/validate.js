const ApiError = require('../utils/ApiError');

/**
 * Validate req[source] against a Joi schema.
 * On failure returns 422 with { field: message } so the React (Formik) form
 * can map server errors straight onto its fields.
 */
const validate = (schema, source = 'body') => (req, res, next) => {
  const { value, error } = schema.validate(req[source], {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });

  if (error) {
    const errors = {};
    error.details.forEach((d) => {
      const key = d.path.join('.');
      if (!errors[key]) errors[key] = d.message.replace(/["]/g, '');
    });
    return next(ApiError.unprocessable('Please correct the highlighted fields', errors));
  }

  req[source] = value;
  return next();
};

module.exports = validate;
