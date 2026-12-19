require('dotenv').config();

module.exports = {
  port: 5000,
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-change-me',
  accessTokenTtl: 60 * 60,          // 1 hour (seconds)
  refreshTokenTtl: 60 * 60 * 24 * 7, // 7 days
  dbFile: process.env.DB_FILE || 'sibms.sqlite',
};