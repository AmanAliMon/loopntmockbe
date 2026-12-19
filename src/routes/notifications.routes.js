const express = require('express');
const db = require('../db');
const { ok, HttpError } = require('../utils/response');
const { parsePagination, paginated } = require('../utils/pagination');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const p = parsePagination(req.query);
  const total = db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ?').get(req.user.sub).c;
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?')
    .all(req.user.sub, p.limit, p.offset);
  res.json(paginated(rows, p, total));
});

router.patch('/readall', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.sub);
  res.json(ok(null, 'All notifications marked as read'));
});

router.get('/:id', (req, res) => {
  const n = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id);
  if (!n) throw new HttpError(404, 'Notification not found', 'NOTIFICATION_NOT_FOUND');
  res.json(ok(n));
});

router.patch('/:id/read', (req, res) => {
  const n = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id);
  if (!n) throw new HttpError(404, 'Notification not found', 'NOTIFICATION_NOT_FOUND');
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ?').run(req.params.id);
  res.json(ok({ ...n, read: 1 }, 'Marked as read'));
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM notifications WHERE id = ?').run(req.params.id);
  res.status(204).send();
});

router.post('/send', (req, res) => {
  const { user_id, title, message } = req.body;
  if (!title) throw new HttpError(400, 'title required', 'VALIDATION_ERROR');
  const info = db.prepare('INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)')
    .run(user_id || req.user.sub, title, message || '');
  res.status(201).json(ok(db.prepare('SELECT * FROM notifications WHERE id = ?').get(info.lastInsertRowid), 'Notification sent'));
});

module.exports = router;