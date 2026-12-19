const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const { ok, HttpError } = require('../utils/response');
const { signAccess, signRefresh, verifyRefresh } = require('../utils/tokens');
const { validate } = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const userView = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/register', validate(registerSchema), (req, res) => {
  const { name, email, password } = req.body;
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) throw new HttpError(409, 'Email already registered', 'EMAIL_EXISTS');

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, role_id) VALUES (?, ?, ?, 2)')
    .run(name, email, hash);
  const user = db
    .prepare(`SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`)
    .get(info.lastInsertRowid);
  res.status(201).json(ok(userView(user), 'User registered'));
});

router.post('/login', validate(loginSchema), (req, res) => {
  const { email, password } = req.body;
  const user = db
    .prepare(`SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = ? AND u.active = 1`)
    .get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  const access_token = signAccess(user);
  const refresh_token = signRefresh(user);
  db.prepare('INSERT INTO refresh_tokens (user_id, token) VALUES (?, ?)').run(user.id, refresh_token);

  res.json(
    ok({
      access_token,
      refresh_token,
      token_type: 'Bearer',
      expires_in: config.accessTokenTtl,
      user: userView(user),
    })
  );
});

router.post('/logout', requireAuth, (req, res) => {
  db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?').run(req.user.sub);
  res.json(ok(null, 'Logged out'));
});

router.post('/refresh', (req, res) => {
  const { refresh_token } = req.body || {};
  if (!refresh_token) throw new HttpError(400, 'refresh_token is required', 'VALIDATION_ERROR');
  let payload;
  try {
    payload = verifyRefresh(refresh_token);
  } catch {
    throw new HttpError(401, 'Invalid refresh token', 'INVALID_TOKEN');
  }
  const stored = db
    .prepare('SELECT * FROM refresh_tokens WHERE token = ? AND revoked = 0')
    .get(refresh_token);
  if (!stored) throw new HttpError(401, 'Refresh token revoked', 'INVALID_TOKEN');

  const user = db
    .prepare(`SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`)
    .get(payload.sub);
  if (!user) throw new HttpError(401, 'User not found', 'INVALID_TOKEN');

  res.json(
    ok({
      access_token: signAccess(user),
      token_type: 'Bearer',
      expires_in: config.accessTokenTtl,
    })
  );
});

router.get('/me', requireAuth, (req, res) => {
  const user = db
    .prepare(`SELECT u.*, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?`)
    .get(req.user.sub);
  if (!user) throw new HttpError(401, 'Unauthorized', 'UNAUTHORIZED');
  res.json(ok(userView(user)));
});

router.post('/forgotpassword', (req, res) => {
  // In real life: generate a reset token, email it, store hashed.
  res.json(ok(null, 'If the email exists, a reset link has been sent'));
});

router.post('/reset-password', (req, res) => {
  const { token, new_password } = req.body || {};
  if (!token || !new_password) {
    throw new HttpError(400, 'token and new_password are required', 'VALIDATION_ERROR');
  }
  // Placeholder: real implementation validates the emailed token.
  res.json(ok(null, 'Password reset successfully'));
});

router.patch('/changepassword', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) {
    throw new HttpError(400, 'current_password and new_password are required', 'VALIDATION_ERROR');
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.sub);
  if (!bcrypt.compareSync(current_password, user.password_hash)) {
    throw new HttpError(400, 'Current password is incorrect', 'INVALID_CREDENTIALS');
  }
  const hash = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
  res.json(ok(null, 'Password changed'));
});

module.exports = router;