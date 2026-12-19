const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { requireAuth } = require('../middleware/auth');
const inventory = require('../services/inventory.service');
const orderService = require('../services/order.service');
const appointmentService = require('../services/appointment.service');

const router = express.Router();
router.use(requireAuth);

router.post('/chat', (req, res) => {
  const { message, session_id } = req.body;
  if (!message) throw new HttpError(400, 'message required', 'VALIDATION_ERROR');
  res.json(ok({
    reply: 'Mock AI response. Connect your LLM here.',
    session_id: session_id || `sess_${Date.now()}`,
  }));
});

router.post('/products/search', (req, res) => {
  const { query = '', available_only } = req.body;
  const q = `%${query.toLowerCase()}%`;
  let rows = db.prepare('SELECT * FROM products WHERE status = ? AND (lower(name) LIKE ? OR lower(sku) LIKE ?)').all('active', q, q);
  if (available_only) rows = rows.filter((p) => p.stock_quantity > 0);
  res.json(ok(rows.map((p) => ({
    id: p.id, name: p.name, price: p.price, stock_quantity: p.stock_quantity, available: p.stock_quantity > 0,
  }))));
});

router.get('/products/:id/availability', (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!p) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  res.json(ok({
    product_id: p.id, name: p.name, available_stock: p.stock_quantity,
    minimum_stock: p.min_stock, availability: inventory.getStockStatus(p),
  }));
});

router.post('/orders', (req, res) => {
  const { customer_id, items, notes } = req.body;
  const order = orderService.createOrder({ customerId: customer_id, items, notes: notes || '' });
  res.status(201).json(ok(order, 'Order created via AI'));
});

router.get('/orders/:id', (req, res) => {
  res.json(ok(orderService.getOrderById(req.params.id)));
});

router.post('/appointments/availability', (req, res) => {
  const { date, duration, employee_id } = req.body;
  if (!date) throw new HttpError(400, 'date required', 'VALIDATION_ERROR');
  res.json(ok({ date, available_slots: appointmentService.generateSlots(date, duration || 30, employee_id || null) }));
});

router.post('/appointments', (req, res) => {
  const apt = appointmentService.createAppointment(req.body);
  res.status(201).json(ok(apt, 'Appointment booked via AI'));
});

router.get('/appointments/:id', (req, res) => {
  const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id);
  if (!apt) throw new HttpError(404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  res.json(ok(apt));
});

router.post('/appointments/:id/cancel', (req, res) => {
  res.json(ok(appointmentService.setStatus(req.params.id, 'cancelled'), 'Appointment cancelled'));
});

router.get('/customers/lookup', (req, res) => {
  const { email, phone } = req.query;
  if (!email && !phone) throw new HttpError(400, 'email or phone required', 'VALIDATION_ERROR');
  const c = db.prepare('SELECT * FROM customers WHERE active = 1 AND (email = ? OR phone = ?)').get(email || '', phone || '');
  if (!c) throw new HttpError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
  res.json(ok(c));
});

router.post('/customers', (req, res) => {
  const { name, email, phone, address } = req.body;
  if (!name) throw new HttpError(400, 'name required', 'VALIDATION_ERROR');
  const info = db.prepare('INSERT INTO customers (name, email, phone, address) VALUES (?, ?, ?, ?)')
    .run(name, email || '', phone || '', address || '');
  res.status(201).json(ok(db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid), 'Customer created via AI'));
});

router.get('/business-info', (req, res) => {
  res.json(ok({
    name: 'SIBMS Business',
    address: 'Karachi, Pakistan',
    phone: '+923001234567',
    email: 'info@sibms.com',
    working_hours: 'Mon-Sat 09:00-18:00',
  }));
});

router.get('/services', (req, res) => {
  res.json(ok([
    { id: 1, name: 'Business Consultation', duration: 30, price: 0 },
    { id: 2, name: 'Product Demo', duration: 45, price: 0 },
    { id: 3, name: 'Technical Support', duration: 60, price: 0 },
  ]));
});

module.exports = router;