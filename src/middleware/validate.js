const { HttpError } = require('../utils/response');

exports.validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    return next(
      new HttpError(422, 'Validation error', 'VALIDATION_ERROR', result.error.flatten())
    );
  }
  req.body = result.data;
  next();
};