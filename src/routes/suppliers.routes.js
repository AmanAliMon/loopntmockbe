const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const search = `%${(req.query.search || '').toLowerCase()}%`;
  const total = db.prepare('SELECT COUNT(*) c FROM suppliers WHERE lower(name) LIKE ?').get(search).c;
  const rows = db
    .prepare('SELECT * FROM suppliers WHERE lower(name) LIKE ? ORDER BY id LIMIT ? OFFSET ?')
    .all(search, p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.post('/', requireAuth, (req, res) => {
  const { name, email, phone, address, contact_person } = req.body;
  if (!name) throw new HttpError(400, 'name required', 'VALIDATION_ERROR');
  const info = db
    .prepare('INSERT INTO suppliers (name, email, phone, address, contact_person) VALUES (?, ?, ?, ?, ?)')
    .run(name, email || '', phone || '', address || '', contact_person || '');
  res.status(201).json(ok(db.prepare('SELECT * FROM suppliers WHERE id = ?').get(info.lastInsertRowid), 'Supplier created'));
});

router.get('/:id/products', (req, res) => res.json(ok([])));
router.get('/:id/transactions', (req, res) => res.json(ok([])));

router.get('/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id);
  if (!s) throw new HttpError(404, 'Supplier not found', 'SUPPLIER_NOT_FOUND');
  res.json(ok(s));
});

router.put('/:id', requireAuth, (req, res) => {
  const { name, email, phone, address, contact_person, status } = req.body;
  db.prepare('UPDATE suppliers SET name=?, email=?, phone=?, address=?, contact_person=?, status=? WHERE id=?')
    .run(name, email || '', phone || '', address || '', contact_person || '', status || 'active', req.params.id);
  res.json(ok(db.prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id), 'Supplier updated'));
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM suppliers WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;