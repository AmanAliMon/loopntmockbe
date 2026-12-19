const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');
const { assertAccess, filterRows } = require('../middleware/scope');
const inventory = require('../services/inventory.service');

const router = express.Router();

function authEither(req, res, next) {
  if (req.user || req.apiKey) return next();
  return requireAuth(req, res, next);
}

// GET /inventory
router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const { low_stock, out_of_stock, product_id } = req.query;
  let rows = db.prepare('SELECT * FROM products').all();
  if (product_id) rows = rows.filter((r) => r.id === parseInt(product_id, 10));
  const mapped = rows.map((r) => ({
    product_id: r.id,
    name: r.name,
    sku: r.sku,
    category_id: r.category_id,
    current_stock: r.stock_quantity,
    minimum_stock: r.min_stock,
    status: inventory.getStockStatus(r),
  }));
  let filtered = mapped;
  if (low_stock === 'true') filtered = filtered.filter((m) => m.status === 'low_stock');
  if (out_of_stock === 'true') filtered = filtered.filter((m) => m.status === 'out_of_stock');

  // scope filter — needs the original product row fields (category_id) for matching
  const visible = filterRows(req, 'products', 'read', filtered);

  res.json(paginated(visible.slice(p.offset, p.offset + p.limit), p, visible.length));
});

router.get('/low-stock', (req, res) => {
  const rows = db.prepare('SELECT * FROM products').all()
    .filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock)
    .map((p) => ({ product_id: p.id, name: p.name, category_id: p.category_id, current_stock: p.stock_quantity, minimum_stock: p.min_stock, status: 'low_stock' }));
  res.json(ok(filterRows(req, 'products', 'read', rows)));
});

router.get('/out-of-stock', (req, res) => {
  const rows = db.prepare('SELECT * FROM products WHERE stock_quantity = 0').all()
    .map((p) => ({ product_id: p.id, name: p.name, category_id: p.category_id, current_stock: 0, minimum_stock: p.min_stock, status: 'out_of_stock' }));
  res.json(ok(filterRows(req, 'products', 'read', rows)));
});

router.get('/summary', (req, res) => {
  let products = db.prepare('SELECT * FROM products').all();
  products = filterRows(req, 'products', 'read', products);
  res.json(ok({
    total_products: products.length,
    total_stock_value: products.reduce((s, p) => s + p.stock_quantity * p.cost_price, 0),
    low_stock_count: products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
    out_of_stock_count: products.filter((p) => p.stock_quantity === 0).length,
    in_stock_count: products.filter((p) => p.stock_quantity > p.min_stock).length,
  }));
});

router.get('/transactions', (req, res) => {
  const p = parsePagination(req.query);
  const total = db.prepare('SELECT COUNT(*) c FROM inventory_transactions').get().c;
  const rows = db
    .prepare('SELECT * FROM inventory_transactions ORDER BY id DESC LIMIT ? OFFSET ?')
    .all(p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.get('/transactions/:id', (req, res) => {
  const tx = db.prepare('SELECT * FROM inventory_transactions WHERE id = ?').get(req.params.id);
  if (!tx) throw new HttpError(404, 'Transaction not found', 'TRANSACTION_NOT_FOUND');
  res.json(ok(tx));
});

// POST /inventory/stock-in
router.post('/stock-in', authEither, (req, res) => {
  const { product_id, quantity, reason, reference } = req.body;
  if (!product_id || !quantity || quantity <= 0) {
    throw new HttpError(400, 'product_id and positive quantity required', 'VALIDATION_ERROR');
  }
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'inventory', 'write', product);
  res.status(201).json(ok(inventory.stockIn(product_id, quantity, reason, reference), 'Stock added'));
});

// POST /inventory/stock-out
router.post('/stock-out', authEither, (req, res) => {
  const { product_id, quantity, reason, reference } = req.body;
  if (!product_id || !quantity || quantity <= 0) {
    throw new HttpError(400, 'product_id and positive quantity required', 'VALIDATION_ERROR');
  }
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'inventory', 'write', product);
  res.status(201).json(ok(inventory.stockOut(product_id, quantity, reason, reference), 'Stock removed'));
});

// POST /inventory/adjustments
router.post('/adjustments', authEither, (req, res) => {
  const { product_id, new_quantity, reason } = req.body;
  if (!product_id || new_quantity === undefined) {
    throw new HttpError(400, 'product_id and new_quantity required', 'VALIDATION_ERROR');
  }
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'inventory', 'write', product);
  res.status(201).json(ok(inventory.adjust(product_id, new_quantity, reason), 'Stock adjusted'));
});

router.get('/:product_id/transactions', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.product_id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'read', product);
  const rows = db
    .prepare('SELECT * FROM inventory_transactions WHERE product_id = ? ORDER BY id DESC')
    .all(req.params.product_id);
  res.json(ok(rows));
});

router.get('/:product_id', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.product_id);
  if (!p) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'products', 'read', p);
  res.json(ok({
    product_id: p.id, name: p.name, category_id: p.category_id, current_stock: p.stock_quantity,
    minimum_stock: p.min_stock, status: inventory.getStockStatus(p),
  }));
});

router.patch('/:product_id', authEither, (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.product_id);
  if (!p) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  assertAccess(req, 'inventory', 'write', p);
  if (req.body.min_stock !== undefined) {
    db.prepare('UPDATE products SET min_stock = ? WHERE id = ?').run(req.body.min_stock, req.params.product_id);
  }
  res.json(ok({ product_id: p.id, minimum_stock: req.body.min_stock ?? p.min_stock }, 'Stock settings updated'));
});

module.exports = router;