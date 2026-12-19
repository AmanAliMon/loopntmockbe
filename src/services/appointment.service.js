const db = require('../db');
const { HttpError } = require('../utils/response');

function checkOverlap(employeeId, startTime, endTime, excludeId = null) {
  const rows = db
    .prepare(
      `SELECT * FROM appointments
       WHERE employee_id = ? AND status NOT IN ('cancelled')
       ${excludeId ? 'AND id != ?' : ''}`
    )
    .all(...(excludeId ? [employeeId, excludeId] : [employeeId]));

  const s = new Date(startTime).getTime();
  const e = new Date(endTime).getTime();
  return rows.find((a) => {
    const aS = new Date(a.start_time).getTime();
    const aE = new Date(a.end_time).getTime();
    return s < aE && e > aS;
  });
}

function createAppointment(data) {
  const { customer_id, employee_id, title, description, start_time, end_time, notes } = data;
  const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND active = 1').get(customer_id);
  if (!customer) throw new HttpError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
  const employee = db.prepare('SELECT * FROM employees WHERE id = ? AND active = 1').get(employee_id);
  if (!employee) throw new HttpError(404, 'Employee not found', 'EMPLOYEE_NOT_FOUND');

  if (new Date(start_time) >= new Date(end_time)) {
    throw new HttpError(400, 'end_time must be after start_time', 'VALIDATION_ERROR');
  }
  if (checkOverlap(employee_id, start_time, end_time)) {
    throw new HttpError(409, 'Time slot already booked', 'DOUBLE_BOOKING');
  }

  const info = db
    .prepare(
      `INSERT INTO appointments (customer_id, employee_id, title, description, start_time, end_time, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, 'scheduled', ?)`
    )
    .run(customer_id, employee_id, title, description || '', start_time, end_time, notes || '');
  return db.prepare('SELECT * FROM appointments WHERE id = ?').get(info.lastInsertRowid);
}

function reschedule(id, start_time, end_time) {
  const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!apt) throw new HttpError(404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  if (checkOverlap(apt.employee_id, start_time, end_time, id)) {
    throw new HttpError(409, 'Time slot already booked', 'DOUBLE_BOOKING');
  }
  db.prepare(
    `UPDATE appointments SET start_time = ?, end_time = ?, status = 'scheduled' WHERE id = ?`
  ).run(start_time, end_time, id);
  return db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
}

function setStatus(id, status) {
  const apt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!apt) throw new HttpError(404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, id);
  return db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
}

function generateSlots(date, durationMinutes = 30, employeeId = null) {
  const slots = [];
  const dayStart = new Date(`${date}T09:00:00+05:00`).getTime();
  const dayEnd = new Date(`${date}T17:00:00+05:00`).getTime();
  const step = durationMinutes * 60000;

  for (let t = dayStart; t + step <= dayEnd; t += step) {
    const start = new Date(t).toISOString();
    const end = new Date(t + step).toISOString();
    const conflict = employeeId ? checkOverlap(employeeId, start, end) : null;
    if (!conflict) slots.push({ start_time: start, end_time: end });
  }
  return slots;
}

module.exports = { createAppointment, reschedule, setStatus, generateSlots, checkOverlap };