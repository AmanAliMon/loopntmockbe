const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');
const svc = require('../services/appointment.service');

const router = express.Router();

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const { status, employee_id, customer_id, date } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('status = ?'); params.push(status); }
  if (employee_id) { where.push('employee_id = ?'); params.push(employee_id); }
  if (customer_id) { where.push('customer_id = ?'); params.push(customer_id); }
  if (date) { where.push("date(start_time) = ?"); params.push(date); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) c FROM appointments ${whereSql}`).get(...params).c;
  const rows = db.prepare(`SELECT * FROM appointments ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...params, p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.get('/availability', (req, res) => {
  const { date, employee_id, duration } = req.query;
  if (!date) throw new HttpError(400, 'date required', 'VALIDATION_ERROR');
  const slots = svc.generateSlots(date, parseInt(duration, 10) || 30, employee_id ? parseInt(employee_id, 10) : null);
  res.json(ok({ date, available_slots: slots }));
});

router.get('/calendar', (req, res) => {
  const from = req.query.from || '1970-01-01';
  const to = req.query.to || '2999-12-31';
  const rows = db.prepare('SELECT * FROM appointments WHERE date(start_time) BETWEEN ? AND ? ORDER BY start_time').all(from, to);
  res.json(ok(rows));
});

router.get('/upcoming', (req, res) => {
  const rows = db.prepare("SELECT * FROM appointments WHERE status = 'scheduled' AND start_time >= datetime('now') ORDER BY start_time").all();
  res.json(ok(rows));
});

router.get('/today', (req, res) => {
  const rows = db.prepare("SELECT * FROM appointments WHERE date(start_time) = date('now') ORDER BY start_time").all();
  res.json(ok(rows));
});

router.post('/', (req, res) => {
  const { customer_id, employee_id, title, description, start_time, end_time, notes } = req.body;
  if (!customer_id || !employee_id || !title || !start_time || !end_time) {
    throw new HttpError(400, 'customer_id, employee_id, title, start_time, end_time required', 'VALIDATION_ERROR');
  }
  res.status(201).json(ok(svc.createAppointment({ customer_id, employee_id, title, description, start_time, end_time, notes }), 'Appointment created'));
});

router.patch('/:id/status', requireAuth, (req, res) => {
  if (!req.body.status) throw new HttpError(400, 'status required', 'VALIDATION_ERROR');
  res.json(ok(svc.setStatus(req.params.id, req.body.status), 'Status updated'));
});

router.post('/:id/reschedule', requireAuth, (req, res) => {
  const { start_time, end_time } = req.body;
  if (!start_time || !end_time) throw new HttpError(400, 'start_time and end_time required', 'VALIDATION_ERROR');
  res.json(ok(svc.reschedule(req.params.id, start_time, end_time), 'Appointment rescheduled'));
});

router.post('/:id/confirm', requireAuth, (req, res) => {
  res.json(ok(svc.setStatus(req.params.id, 'confirmed'), 'Appointment confirmed'));
});

router.post('/:id/cancel', requireAuth, (req, res) => {
  res.json(ok(svc.setStatus(req.params.id, 'cancelled'), 'Appointment cancelled'));
});

router.get('/:id', (req, res) => {
  const a = db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id);
  if (!a) throw new HttpError(404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  res.json(ok(a));
});

router.put('/:id', requireAuth, (req, res) => {
  const { customer_id, employee_id, title, description, start_time, end_time, notes, status } = req.body;
  db.prepare(
    `UPDATE appointments SET customer_id=?, employee_id=?, title=?, description=?, start_time=?, end_time=?, notes=?, status=? WHERE id=?`
  ).run(customer_id, employee_id, title, description || '', start_time, end_time, notes || '', status || 'scheduled', req.params.id);
  res.json(ok(db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id), 'Appointment replaced'));
});

router.patch('/:id', requireAuth, (req, res) => {
  const fields = ['title', 'description', 'start_time', 'end_time', 'notes', 'status'];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) { updates.push(`${f} = ?`); params.push(req.body[f]); }
  }
  if (!updates.length) throw new HttpError(400, 'No fields to update', 'VALIDATION_ERROR');
  params.push(req.params.id);
  db.prepare(`UPDATE appointments SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  res.json(ok(db.prepare('SELECT * FROM appointments WHERE id = ?').get(req.params.id), 'Appointment updated'));
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare("UPDATE appointments SET status = 'cancelled' WHERE id = ?").run(req.params.id);
  res.status(204).send();
});

module.exports = router;