const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');
const { assertAccess } = require('../middleware/scope');
const orderService = require('../services/order.service');

const router = express.Router();

function authEither(req, res, next) {
  if (req.user || req.apiKey) return next();
  return requireAuth(req, res, next);
}

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const { status, customer_id, start_date, end_date } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('status = ?'); params.push(status); }
  if (customer_id) { where.push('customer_id = ?'); params.push(customer_id); }
  if (start_date) { where.push('created_at >= ?'); params.push(start_date); }
  if (end_date) { where.push('created_at <= ?'); params.push(end_date); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) c FROM orders ${whereSql}`).get(...params).c;
  const rows = db.prepare(`SELECT * FROM orders ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.get('/statistics', authEither, (req, res) => {
  const total = db.prepare('SELECT COUNT(*) c FROM orders').get().c;
  const pending = db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'pending'").get().c;
  const completed = db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'completed'").get().c;
  const cancelled = db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'cancelled'").get().c;
  const revenue = db.prepare("SELECT COALESCE(SUM(total), 0) s FROM orders WHERE status != 'cancelled'").get().s;
  res.json(ok({ total_orders: total, pending_orders: pending, completed_orders: completed, cancelled_orders: cancelled, total_revenue: revenue }));
});

router.post('/', authEither, (req, res) => {
  const { customer_id, items, notes } = req.body;
  if (!customer_id || !Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, 'customer_id and items required', 'VALIDATION_ERROR');
  }
  // scope check against the customer_id the order is being created for
  assertAccess(req, 'orders', 'create', { customer_id });
  const order = orderService.createOrder({ customerId: customer_id, items, notes: notes || '' });
  res.status(201).json(ok(order, 'Order created'));
});

router.get('/:id/items', (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'read', order);
  res.json(ok(db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(req.params.id)));
});

router.post('/:id/items', authEither, (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'update', order);
  const { product_id, quantity } = req.body;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  db.prepare('INSERT INTO order_items (order_id, product_id, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?)')
    .run(order.id, product.id, quantity, product.price, quantity * product.price);
  res.status(201).json(ok(orderService.getOrderById(order.id), 'Item added'));
});

router.patch('/:id/items/:item_id', authEither, (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'update', order);
  const { quantity } = req.body;
  db.prepare('UPDATE order_items SET quantity = ?, subtotal = quantity * unit_price WHERE id = ? AND order_id = ?')
    .run(quantity, req.params.item_id, req.params.id);
  res.json(ok(orderService.getOrderById(req.params.id), 'Item updated'));
});

router.delete('/:id/items/:item_id', authEither, (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'update', order);
  db.prepare('DELETE FROM order_items WHERE id = ? AND order_id = ?').run(req.params.item_id, req.params.id);
  res.status(204).send();
});

router.get('/:id/invoice', (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'read', order);
  res.json(ok({ invoice_number: `INV-${order.id}`, order, issued_at: new Date().toISOString() }));
});

router.patch('/:id/status', authEither, (req, res) => {
  const { status } = req.body;
  if (!status) throw new HttpError(400, 'status required', 'VALIDATION_ERROR');
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'update', order);
  res.json(ok(orderService.updateStatus(req.params.id, status), 'Status updated'));
});

router.get('/:id', (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'read', order);
  res.json(ok(order));
});

router.patch('/:id', authEither, (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'update', order);
  const allowed = ['notes', 'discount'];
  const updates = [];
  const params = [];
  for (const f of allowed) {
    if (req.body[f] !== undefined) { updates.push(`${f} = ?`); params.push(req.body[f]); }
  }
  if (!updates.length) throw new HttpError(400, 'No fields to update', 'VALIDATION_ERROR');
  params.push(req.params.id);
  db.prepare(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json(ok(orderService.getOrderById(req.params.id), 'Order updated'));
});

router.delete('/:id', authEither, (req, res) => {
  const order = orderService.getOrderById(req.params.id);
  assertAccess(req, 'orders', 'update', order);
  orderService.updateStatus(req.params.id, 'cancelled');
  res.status(204).send();
});

module.exports = router;