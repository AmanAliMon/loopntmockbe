const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');
const { assertAccess, filterRows } = require('../middleware/scope');

const router = express.Router();

// Auth either via JWT (req.user set) or API key (req.apiKey set)
function authEither(req, res, next) {
  if (req.apiKey) return next();          // API key path
  return requireAuth(req, res, next);     // JWT path
}

// GET /products  — list with filters + scope filtering
router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const { search, category_id, status, min_price, max_price, sort_by, order } = req.query;
  const where = [];
  const params = [];
  if (search) {
    where.push('(lower(name) LIKE ? OR lower(sku) LIKE ?)');
    params.push(`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`);
  }
  if (category_id) { where.push('category_id = ?'); params.push(category_id); }
  if (status) { where.push('status = ?'); params.push(status); }
  if (min_price) { where.push('price >= ?'); params.push(min_price); }
  if (max_price) { where.push('price <= ?'); params.push(max_price); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sortable = ['price', 'name', 'created_at', 'stock_quantity'];
  const sort = sortable.includes(sort_by) ? sort_by : 'id';
  const dir = order === 'desc' ? 'DESC' : 'ASC';

  const rows = db
    .prepare(`SELECT * FROM products ${whereSql} ORDER BY ${sort} ${dir}`)
    .all(...params);

  // filter rows by API key scope (no-op for JWT users)
  const visible = filterRows(req, 'products', 'read', rows);

  const total = visible.length;
  const start = (p.page - 1) * p.limit;
  res.json(paginated(visible.slice(start, start + p.limit), p, total));
});

// POST /products — create
router.post('/', authEither, (req, res) => {
  const { name, sku, description, category_id, price, cost_price, initial_stock, min_stock, unit } = req.body;
  if (!name || !sku) throw new HttpError(400, 'name and sku required', 'VALIDATION_ERROR');
  if (db.prepare('SELECT id FROM products WHERE sku = ?').get(sku)) {
    throw new HttpError(409, 'SKU already exists', 'SKU_EXISTS');
  }
  // scope check: the key must be allowed to create products in this category
  assertAccess(req, 'products', 'create', { category_id: category_id || null });

  const info = db
    .prepare(
      `INSERT INTO products (name, sku, description, category_id, price, cost_price, stock_quantity, min_stock, unit)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(name, sku, description || '', category_id || null, price || 0, cost_price || 0, initial_stock || 0, min_stock || 0, unit || 'piece');
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(ok(product, 'Product created'));
});

// GET /products/search?q=...
router.get('/search', (req, res) => {
  const q = `%${(req.query.q || '').toLowerCase()}%`;
  const rows = db
    .prepare('SELECT * FROM products WHERE lower(name) LIKE ? OR lower(sku) LIKE ? LIMIT 50')
    .all(q, q);
  res.json(ok(filterRows(req, 'products', 'read', rows)));
});

// GET /products/sku/:sku
router.get('/sku/:sku', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE sku = ?').get(req.params.sku);
  if (!p) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'read', p);
  res.json(ok(p));
});

// GET /products/:id/history
router.get('/:id/history', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'read', product);
  const rows = db
    .prepare('SELECT * FROM inventory_transactions WHERE product_id = ? ORDER BY id DESC')
    .all(req.params.id);
  res.json(ok(rows));
});

// PATCH /products/:id/status
router.patch('/:id/status', authEither, (req, res) => {
  const { status } = req.body;
  if (!status) throw new HttpError(400, 'status required', 'VALIDATION_ERROR');
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'update', product);
  db.prepare('UPDATE products SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json(ok(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id), 'Status updated'));
});

// GET /products/:id
router.get('/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!p) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'read', p);
  res.json(ok(p));
});

// PUT /products/:id — full replace
router.put('/:id', authEither, (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'update', product);

  const { name, sku, description, category_id, price, cost_price, min_stock, unit, status } = req.body;
  db.prepare(
    `UPDATE products SET name=?, sku=?, description=?, category_id=?, price=?, cost_price=?, min_stock=?, unit=?, status=? WHERE id=?`
  ).run(name, sku, description || '', category_id || null, price || 0, cost_price || 0, min_stock || 0, unit || 'piece', status || 'active', req.params.id);
  res.json(ok(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id), 'Product replaced'));
});

// PATCH /products/:id — partial update
router.patch('/:id', authEither, (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'update', product);

  const fields = ['name', 'sku', 'description', 'category_id', 'price', 'cost_price', 'min_stock', 'unit', 'status'];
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
  db.prepare(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json(ok(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id), 'Product updated'));
});

// DELETE /products/:id
router.delete('/:id', authEither, (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'delete', product);
  db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;