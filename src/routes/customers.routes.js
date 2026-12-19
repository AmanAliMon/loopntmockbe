const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const { search, email, phone } = req.query;
  const where = ['active = 1'];
  const params = [];
  if (search) { where.push('lower(name) LIKE ?'); params.push(`%${search.toLowerCase()}%`); }
  if (email) { where.push('email = ?'); params.push(email); }
  if (phone) { where.push('phone = ?'); params.push(phone); }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) c FROM customers ${whereSql}`).get(...params).c;
  const rows = db.prepare(`SELECT * FROM customers ${whereSql} ORDER BY id LIMIT ? OFFSET ?`).all(...params, p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.post('/', (req, res) => {
  const { name, email, phone, address } = req.body;
  if (!name) throw new HttpError(400, 'name required', 'VALIDATION_ERROR');
  const info = db.prepare('INSERT INTO customers (name, email, phone, address) VALUES (?, ?, ?, ?)')
    .run(name, email || '', phone || '', address || '');
  res.status(201).json(ok(db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid), 'Customer created'));
});

router.get('/search', (req, res) => {
  const q = `%${(req.query.q || '').toLowerCase()}%`;
  res.json(ok(db
    .prepare('SELECT * FROM customers WHERE active = 1 AND (lower(name) LIKE ? OR lower(email) LIKE ? OR phone LIKE ?) LIMIT 50')
    .all(q, q, q)));
});

router.get('/:id/orders', (req, res) => {
  res.json(ok(db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC').all(req.params.id)));
});

router.get('/:id/appointments', (req, res) => {
  res.json(ok(db.prepare('SELECT * FROM appointments WHERE customer_id = ? ORDER BY id DESC').all(req.params.id)));
});

router.get('/:id/history', (req, res) => {
  const orders = db.prepare('SELECT id, created_at FROM orders WHERE customer_id = ?').all(req.params.id)
    .map((o) => ({ type: 'order', id: o.id, date: o.created_at }));
  const apts = db.prepare('SELECT id, start_time FROM appointments WHERE customer_id = ?').all(req.params.id)
    .map((a) => ({ type: 'appointment', id: a.id, date: a.start_time }));
  res.json(ok([...orders, ...apts].sort((a, b) => (a.date < b.date ? 1 : -1))));
});

router.get('/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!c) throw new HttpError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
  res.json(ok(c));
});

router.put('/:id', (req, res) => {
  const { name, email, phone, address } = req.body;
  db.prepare('UPDATE customers SET name=?, email=?, phone=?, address=? WHERE id=?')
    .run(name, email || '', phone || '', address || '', req.params.id);
  res.json(ok(db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id), 'Customer updated'));
});

router.patch('/:id', (req, res) => {
  const fields = ['name', 'email', 'phone', 'address'];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) { updates.push(`${f} = ?`); params.push(req.body[f]); }
  }
  if (!updates.length) throw new HttpError(400, 'No fields to update', 'VALIDATION_ERROR');
  params.push(req.params.id);
  db.prepare(`UPDATE customers SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json(ok(db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id), 'Customer updated'));
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('UPDATE customers SET active = 0 WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;