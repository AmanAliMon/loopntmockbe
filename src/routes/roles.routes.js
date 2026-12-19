const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

router.get('/', (req, res) => res.json(ok(db.prepare('SELECT * FROM roles').all())));

router.post('/', (req, res) => {
  const { name, description } = req.body;
  if (!name) throw new HttpError(400, 'name required', 'VALIDATION_ERROR');
  const info = db.prepare('INSERT INTO roles (name, description) VALUES (?, ?)').run(name, description || '');
  res.status(201).json(ok(db.prepare('SELECT * FROM roles WHERE id = ?').get(info.lastInsertRowid), 'Role created'));
});

router.get('/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM roles WHERE id = ?').get(req.params.id);
  if (!r) throw new HttpError(404, 'Role not found', 'ROLE_NOT_FOUND');
  res.json(ok(r));
});

router.patch('/:id', (req, res) => {
  db.prepare('UPDATE roles SET name = COALESCE(?, name), description = COALESCE(?, description) WHERE id = ?')
    .run(req.body.name ?? null, req.body.description ?? null, req.params.id);
  res.json(ok(db.prepare('SELECT * FROM roles WHERE id = ?').get(req.params.id), 'Role updated'));
});

router.delete('/:id', (req, res) => {
  const inUse = db.prepare('SELECT COUNT(*) c FROM users WHERE role_id = ?').get(req.params.id).c;
  if (inUse) throw new HttpError(409, 'Role is in use', 'ROLE_IN_USE');
  db.prepare('DELETE FROM roles WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;