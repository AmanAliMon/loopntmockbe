const { fail, HttpError } = require('../utils/response');

exports.notFound = (req, res) => {
  res.status(404).json(fail(`Route not found: ${req.method} ${req.path}`, 'ROUTE_NOT_FOUND'));
};

exports.errorHandler = (err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json(fail(err.message, err.code, err.details));
  }
  console.error(err);
  res.status(500).json(fail('Internal server error', 'INTERNAL_ERROR'));
};