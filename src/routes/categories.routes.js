const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', (req, res) => res.json(ok(db.prepare('SELECT * FROM categories').all())));

router.post('/', requireAuth, (req, res) => {
  const { name, description, parent_id } = req.body;
  if (!name) throw new HttpError(400, 'name required', 'VALIDATION_ERROR');
  const info = db
    .prepare('INSERT INTO categories (name, description, parent_id) VALUES (?, ?, ?)')
    .run(name, description || '', parent_id || null);
  res.status(201).json(ok(db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid), 'Category created'));
});

router.get('/:id/products', (req, res) => {
  res.json(ok(db.prepare('SELECT * FROM products WHERE category_id = ?').all(req.params.id)));
});

router.get('/:id', (req, res) => {
  const c = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id);
  if (!c) throw new HttpError(404, 'Category not found', 'CATEGORY_NOT_FOUND');
  res.json(ok(c));
});

router.put('/:id', requireAuth, (req, res) => {
  const { name, description, parent_id } = req.body;
  db.prepare('UPDATE categories SET name=?, description=?, parent_id=? WHERE id=?')
    .run(name, description || '', parent_id || null, req.params.id);
  res.json(ok(db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id), 'Category updated'));
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;