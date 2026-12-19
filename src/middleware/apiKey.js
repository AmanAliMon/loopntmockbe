const crypto = require('crypto');
const db = require('../db');
const { HttpError } = require('../utils/response');

/**
 * Authenticates a request via X-API-Key header.
 * Attaches req.apiKey = { id, userId, scopes } on success.
 * Calls next() with no req.user when no key present — allows JWT routes to still work.
 */
exports.optionalApiKey = (req, res, next) => {
  const raw = req.headers['x-api-key'];
  if (!raw) return next();

  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const key = db.prepare('SELECT * FROM api_keys WHERE key_hash = ? AND active = 1').get(hash);
  if (!key) return next(new HttpError(401, 'Invalid API key', 'UNAUTHORIZED'));
  if (key.expires_at && new Date(key.expires_at) < new Date()) {
    return next(new HttpError(401, 'API key expired', 'UNAUTHORIZED'));
  }

  db.prepare("UPDATE api_keys SET last_used_at = datetime('now') WHERE id = ?").run(key.id);

  req.apiKey = {
    id: key.id,
    userId: key.user_id,
    scopes: JSON.parse(key.scopes || '[]'),
  };
  next();
};

/**
 * Strict variant — requires an API key, rejects if none.
 */
exports.requireApiKey = (req, res, next) => {
  if (!req.headers['x-api-key']) {
    return next(new HttpError(401, 'API key required', 'UNAUTHORIZED'));
  }
  exports.optionalApiKey(req, res, next);
};