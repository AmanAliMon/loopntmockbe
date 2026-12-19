const jwt = require('jsonwebtoken');
const config = require('../config');

exports.signAccess = (user) =>
  jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    config.jwtSecret,
    { expiresIn: config.accessTokenTtl }
  );

exports.signRefresh = (user) =>
  jwt.sign({ sub: user.id, type: 'refresh' }, config.jwtRefreshSecret, {
    expiresIn: config.refreshTokenTtl,
  });

exports.verifyAccess = (token) => jwt.verify(token, config.jwtSecret);
exports.verifyRefresh = (token) => jwt.verify(token, config.jwtRefreshSecret);