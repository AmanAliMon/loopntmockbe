const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

const view = (k) => ({
  id: k.id,
  name: k.name,
  user_id: k.user_id,
  scopes: JSON.parse(k.scopes || '[]'),
  active: !!k.active,
  expires_at: k.expires_at,
  last_used_at: k.last_used_at,
  created_at: k.created_at,
});

// All management endpoints require admin JWT
router.use(requireAuth, requireRole('admin'));

// List keys (never expose key_hash)
router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM api_keys ORDER BY id DESC').all();
  res.json(ok(rows.map(view)));
});

// Create a key — raw key shown ONCE
router.post('/', (req, res) => {
  const { name, scopes = [], expires_at = null } = req.body;
  if (!name) throw new HttpError(400, 'name is required', 'VALIDATION_ERROR');
  if (!Array.isArray(scopes)) throw new HttpError(400, 'scopes must be an array', 'VALIDATION_ERROR');

  const raw = 'sibms_' + crypto.randomBytes(24).toString('hex');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');

  const info = db
    .prepare(
      `INSERT INTO api_keys (name, key_hash, user_id, scopes, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(name, hash, req.user.sub, JSON.stringify(scopes), expires_at);

  res.status(201).json(
    ok(
      { id: info.lastInsertRowid, name, key: raw, scopes, expires_at },
      'API key created — save this key now, it will not be shown again'
    )
  );
});

// Revoke (soft delete)
router.delete('/:id', (req, res) => {
  const info = db.prepare('UPDATE api_keys SET active = 0 WHERE id = ?').run(req.params.id);
  if (info.changes === 0) throw new HttpError(404, 'API key not found', 'API_KEY_NOT_FOUND');
  res.status(204).send();
});

module.exports = router;