const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { notFound, errorHandler } = require('./middleware/error');
const { optionalApiKey } = require('./middleware/apiKey');

const app = express();

app.use(cors());

app.use((req, res, next) => {
  console.log('REQUEST:', req.method, req.originalUrl);
  next();
});

app.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  skip: (req) => req.method === 'OPTIONS',
}));

app.use(express.json({ limit: '1mb' }));

// Attach req.apiKey if X-API-Key header present. No-op otherwise.
app.use(optionalApiKey);

const BASE = '/api/v1';
const routes = {
  auth: './routes/auth.routes',
  users: './routes/users.routes',
  roles: './routes/roles.routes',
  products: './routes/products.routes',
  categories: './routes/categories.routes',
  inventory: './routes/inventory.routes',
  suppliers: './routes/suppliers.routes',
  customers: './routes/customers.routes',
  orders: './routes/orders.routes',
  appointments: './routes/appointments.routes',
  employees: './routes/employees.routes',
  dashboard: './routes/dashboard.routes',
  notifications: './routes/notifications.routes',
  ai: './routes/ai.routes',
  'api-keys': './routes/apiKeys.routes',
};

for (const [key, path] of Object.entries(routes)) {
  app.use(`${BASE}/${key}`, require(path));
}

app.use(`${BASE}/reports`, require('./routes/reports.routes'));
app.use('/mcp', require('./routes/mcp.routes'));

app.get('/health', (req, res) => res.json({ ok: true, service: 'sibms-api', time: new Date().toISOString() }));

app.use(notFound);
app.use(errorHandler);

module.exports = app;