const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const view = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: !!u.active, created_at: u.created_at });

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const search = `%${(req.query.search || '').toLowerCase()}%`;
  const total = db
    .prepare(`SELECT COUNT(*) c FROM users u WHERE lower(u.name) LIKE ? OR lower(u.email) LIKE ?`)
    .get(search, search).c;
  const rows = db
    .prepare(
      `SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id
       WHERE lower(u.name) LIKE ? OR lower(u.email) LIKE ?
       ORDER BY u.id LIMIT ? OFFSET ?`
    )
    .all(search, search, p.limit, p.offset);
  res.json(paginated(rows.map(view), p, total));
});

router.post('/', (req, res) => {
  const { name, email, password, role_id } = req.body;
  if (!name || !email) throw new HttpError(400, 'name and email required', 'VALIDATION_ERROR');
  const hash = bcrypt.hashSync(password || 'password123', 10);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role_id) VALUES (?, ?, ?, ?)')
    .run(name, email, hash, role_id || 2);
  const u = db
    .prepare('SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?')
    .get(info.lastInsertRowid);
  res.status(201).json(ok(view(u), 'User created'));
});

router.get('/:id', (req, res) => {
  const u = db
    .prepare('SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?')
    .get(req.params.id);
  if (!u) throw new HttpError(404, 'User not found', 'USER_NOT_FOUND');
  res.json(ok(view(u)));
});

router.put('/:id', (req, res) => {
  const { name, email, role_id } = req.body;
  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!existing) throw new HttpError(404, 'User not found', 'USER_NOT_FOUND');
  db.prepare('UPDATE users SET name = ?, email = ?, role_id = ? WHERE id = ?').run(
    name, email, role_id || 2, req.params.id
  );
  const u = db
    .prepare('SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?')
    .get(req.params.id);
  res.json(ok(view(u), 'User replaced'));
});

router.patch('/:id', (req, res) => {
  const fields = ['name', 'email', 'role_id'];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = ?`);
      params.push(req.body[f]);
    }
  }
  if (!updates.length) throw new HttpError(400, 'No fields to update', 'VALIDATION_ERROR');
  params.push(req.params.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  const u = db
    .prepare('SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?')
    .get(req.params.id);
  res.json(ok(view(u), 'User updated'));
});

router.delete('/:id', (req, res) => {
  const u = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!u) throw new HttpError(404, 'User not found', 'USER_NOT_FOUND');
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

router.put('/:id/roles', (req, res) => {
  const { role_id } = req.body;
  if (!role_id) throw new HttpError(400, 'role_id is required', 'VALIDATION_ERROR');
  db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run(role_id, req.params.id);
  const u = db
    .prepare('SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?')
    .get(req.params.id);
  res.json(ok(view(u), 'Roles assigned'));
});

module.exports = router;