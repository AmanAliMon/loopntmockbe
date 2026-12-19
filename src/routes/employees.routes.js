const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');
const svc = require('../services/appointment.service');

const router = express.Router();

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const total = db.prepare('SELECT COUNT(*) c FROM employees WHERE active = 1').get().c;
  const rows = db.prepare('SELECT * FROM employees WHERE active = 1 ORDER BY id LIMIT ? OFFSET ?').all(p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.post('/', requireAuth, (req, res) => {
  const { name, email, role, working_hours } = req.body;
  if (!name) throw new HttpError(400, 'name required', 'VALIDATION_ERROR');
  const info = db.prepare('INSERT INTO employees (name, email, role, working_hours) VALUES (?, ?, ?, ?)')
    .run(name, email || '', role || 'staff', working_hours || 'Mon-Fri 09:00-17:00');
  res.status(201).json(ok(db.prepare('SELECT * FROM employees WHERE id = ?').get(info.lastInsertRowid), 'Employee created'));
});

router.get('/:id/appointments', (req, res) => {
  res.json(ok(db.prepare('SELECT * FROM appointments WHERE employee_id = ? ORDER BY start_time').all(req.params.id)));
});

router.get('/:id/availability', (req, res) => {
  const date = req.query.date;
  if (!date) throw new HttpError(400, 'date required', 'VALIDATION_ERROR');
  res.json(ok({ employee_id: parseInt(req.params.id, 10), date, available_slots: svc.generateSlots(date, parseInt(req.query.duration, 10) || 30, parseInt(req.params.id, 10)) }));
});

router.get('/:id/schedule', (req, res) => {
  const e = db.prepare('SELECT * FROM employees WHERE id = ?').get(req.params.id);
  if (!e) throw new HttpError(404, 'Employee not found', 'EMPLOYEE_NOT_FOUND');
  res.json(ok({ employee_id: e.id, working_hours: e.working_hours, appointments: db.prepare('SELECT * FROM appointments WHERE employee_id = ?').all(e.id) }));
});

router.put('/:id/working-hours', requireAuth, (req, res) => {
  const { working_hours } = req.body;
  if (!working_hours) throw new HttpError(400, 'working_hours required', 'VALIDATION_ERROR');
  db.prepare('UPDATE employees SET working_hours = ? WHERE id = ?').run(working_hours, req.params.id);
  res.json(ok({ employee_id: parseInt(req.params.id, 10), working_hours }, 'Working hours set'));
});

router.get('/:id', (req, res) => {
  const e = db.prepare('SELECT * FROM employees WHERE id = ?').get(req.params.id);
  if (!e) throw new HttpError(404, 'Employee not found', 'EMPLOYEE_NOT_FOUND');
  res.json(ok(e));
});

router.put('/:id', requireAuth, (req, res) => {
  const { name, email, role, working_hours } = req.body;
  db.prepare('UPDATE employees SET name=?, email=?, role=?, working_hours=? WHERE id=?')
    .run(name, email || '', role || 'staff', working_hours || 'Mon-Fri 09:00-17:00', req.params.id);
  res.json(ok(db.prepare('SELECT * FROM employees WHERE id = ?').get(req.params.id), 'Employee updated'));
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('UPDATE employees SET active = 0 WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

module.exports = router;