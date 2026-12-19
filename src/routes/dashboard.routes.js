const express = require('express');
const db = require('../db');
const { ok } = require('../utils/response');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const total_products = db.prepare('SELECT COUNT(*) c FROM products').get().c;
  const total_customers = db.prepare('SELECT COUNT(*) c FROM customers WHERE active = 1').get().c;
  const total_orders = db.prepare('SELECT COUNT(*) c FROM orders').get().c;
  const pending_orders = db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'pending'").get().c;
  const low_stock_products = db.prepare('SELECT COUNT(*) c FROM products WHERE stock_quantity > 0 AND stock_quantity <= min_stock').get().c;
  const today_appointments = db.prepare("SELECT COUNT(*) c FROM appointments WHERE date(start_time) = date('now')").get().c;
  const upcoming_appointments = db.prepare("SELECT COUNT(*) c FROM appointments WHERE status = 'scheduled' AND start_time >= datetime('now')").get().c;
  const total_revenue = db.prepare("SELECT COALESCE(SUM(total), 0) s FROM orders WHERE status != 'cancelled'").get().s;

  res.json(ok({
    total_products, total_customers, total_orders, pending_orders,
    low_stock_products, today_appointments, upcoming_appointments, total_revenue,
  }));
});

router.get('/inventory', (req, res) => {
  const products = db.prepare('SELECT * FROM products').all();
  res.json(ok({
    total_stock_value: products.reduce((s, p) => s + p.stock_quantity * p.cost_price, 0),
    low_stock: products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
    out_of_stock: products.filter((p) => p.stock_quantity === 0).length,
    in_stock: products.filter((p) => p.stock_quantity > p.min_stock).length,
  }));
});

router.get('/orders', (req, res) => {
  res.json(ok({
    total: db.prepare('SELECT COUNT(*) c FROM orders').get().c,
    pending: db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'pending'").get().c,
    completed: db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'completed'").get().c,
    revenue: db.prepare("SELECT COALESCE(SUM(total), 0) s FROM orders WHERE status != 'cancelled'").get().s,
  }));
});

router.get('/appointments', (req, res) => {
  res.json(ok({
    total: db.prepare('SELECT COUNT(*) c FROM appointments').get().c,
    scheduled: db.prepare("SELECT COUNT(*) c FROM appointments WHERE status = 'scheduled'").get().c,
    confirmed: db.prepare("SELECT COUNT(*) c FROM appointments WHERE status = 'confirmed'").get().c,
    cancelled: db.prepare("SELECT COUNT(*) c FROM appointments WHERE status = 'cancelled'").get().c,
  }));
});

module.exports = router;