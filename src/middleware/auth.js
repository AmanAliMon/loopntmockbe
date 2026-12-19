const { verifyAccess } = require('../utils/tokens');
const { HttpError } = require('../utils/response');

exports.requireAuth = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new HttpError(401, 'Missing or invalid Authorization header', 'UNAUTHORIZED'));
  }
  try {
    req.user = verifyAccess(token);
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired token', 'UNAUTHORIZED'));
  }
};

exports.requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'Unauthorized', 'UNAUTHORIZED'));
  if (!roles.includes(req.user.role)) {
    return next(new HttpError(403, 'Permission denied', 'FORBIDDEN'));
  }
  next();
};