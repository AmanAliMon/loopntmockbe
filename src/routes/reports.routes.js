const express = require('express');
const db = require('../db');
const { ok } = require('../utils/response');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/inventory', (req, res) => {
  res.json(ok({ generated_at: new Date().toISOString(), products: db.prepare('SELECT * FROM products').all() }));
});
router.get('/sales', (req, res) => {
  res.json(ok({
    generated_at: new Date().toISOString(),
    total_revenue: db.prepare("SELECT COALESCE(SUM(total), 0) s FROM orders WHERE status != 'cancelled'").get().s,
    orders: db.prepare('SELECT * FROM orders ORDER BY id DESC').all(),
  }));
});
router.get('/orders', (req, res) => {
  res.json(ok({ generated_at: new Date().toISOString(), orders: db.prepare('SELECT * FROM orders ORDER BY id DESC').all() }));
});
router.get('/appointments', (req, res) => {
  res.json(ok({ generated_at: new Date().toISOString(), appointments: db.prepare('SELECT * FROM appointments ORDER BY id DESC').all() }));
});
router.get('/customers', (req, res) => {
  res.json(ok({ generated_at: new Date().toISOString(), customers: db.prepare('SELECT * FROM customers').all() }));
});

module.exports = router;