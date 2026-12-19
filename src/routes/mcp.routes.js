const express = require('express');
const db = require('../db');
const { ok, fail, HttpError } = require('../utils/response');
const { requireApiKey } = require('../middleware/apiKey');
const { assertAccess } = require('../middleware/scope');
const inventory = require('../services/inventory.service');
const orderService = require('../services/order.service');
const appointmentService = require('../services/appointment.service');

const router = express.Router();

// Tool name → [resource, action] for scope checking
const toolToResource = {
  search_products: ['products', 'read'],
  get_product: ['products', 'read'],
  check_inventory: ['products', 'read'],
  add_stock: ['inventory', 'write'],
  create_order: ['orders', 'create'],
  get_order: ['orders', 'read'],
  search_customers: ['customers', 'read'],
  create_customer: ['customers', 'create'],
  check_appointment_availability: ['appointments', 'read'],
  book_appointment: ['appointments', 'create'],
  reschedule_appointment: ['appointments', 'update'],
  cancel_appointment: ['appointments', 'update'],
  get_business_summary: ['dashboard', 'read'],
};

const tools = {
  search_products: (params) => {
    const q = `%${(params.query || '').toLowerCase()}%`;
    return db.prepare('SELECT id, name, sku, price, stock_quantity, category_id FROM products WHERE lower(name) LIKE ? OR lower(sku) LIKE ? LIMIT 50').all(q, q);
  },
  get_product: (params) => db.prepare('SELECT * FROM products WHERE id = ?').get(params.product_id) || null,
  check_inventory: (params) => {
    const p = params.product_id
      ? db.prepare('SELECT * FROM products WHERE id = ?').get(params.product_id)
      : db.prepare('SELECT * FROM products WHERE sku = ?').get(params.sku);
    if (!p) return null;
    return {
      product_id: p.id, product_name: p.name, available_stock: p.stock_quantity,
      minimum_stock: p.min_stock, availability: inventory.getStockStatus(p),
    };
  },
  add_stock: (params) => inventory.stockIn(params.product_id, params.quantity, params.reason || 'MCP stock in', params.reference || ''),
  create_order: (params) => orderService.createOrder({ customerId: params.customer_id, items: params.items, notes: params.notes || '' }),
  get_order: (params) => orderService.getOrderById(params.order_id),
  search_customers: (params) => {
    const q = `%${(params.query || '').toLowerCase()}%`;
    return db.prepare('SELECT * FROM customers WHERE active = 1 AND (lower(name) LIKE ? OR lower(email) LIKE ? OR phone LIKE ?) LIMIT 20').all(q, q, q);
  },
  create_customer: (params) => {
    const info = db.prepare('INSERT INTO customers (name, email, phone, address) VALUES (?, ?, ?, ?)')
      .run(params.name, params.email || '', params.phone || '', params.address || '');
    return db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid);
  },
  check_appointment_availability: (params) =>
    appointmentService.generateSlots(params.date, params.duration || 30, params.employee_id || null),
  book_appointment: (params) => appointmentService.createAppointment(params),
  reschedule_appointment: (params) => appointmentService.reschedule(params.appointment_id, params.start_time, params.end_time),
  cancel_appointment: (params) => appointmentService.setStatus(params.appointment_id, 'cancelled'),
  get_business_summary: () => ({
    total_products: db.prepare('SELECT COUNT(*) c FROM products').get().c,
    total_customers: db.prepare('SELECT COUNT(*) c FROM customers WHERE active = 1').get().c,
    total_orders: db.prepare('SELECT COUNT(*) c FROM orders').get().c,
    pending_orders: db.prepare("SELECT COUNT(*) c FROM orders WHERE status = 'pending'").get().c,
    low_stock_products: db.prepare('SELECT COUNT(*) c FROM products WHERE stock_quantity > 0 AND stock_quantity <= min_stock').get().c,
    total_revenue: db.prepare("SELECT COALESCE(SUM(total), 0) s FROM orders WHERE status != 'cancelled'").get().s,
  }),
};

// GET /mcp — tool list (public for discoverability, no auth)
router.get('/', (req, res) => {
  res.json(ok({
    protocol: 'mcp-mock',
    tools: Object.keys(tools),
  }));
});

// POST /mcp — dispatch (requires API key, checks scope per tool)
router.post('/', requireApiKey, (req, res) => {
  const { tool, params = {} } = req.body || {};
  if (!tool) throw new HttpError(400, 'tool is required', 'VALIDATION_ERROR');
  const handler = tools[tool];
  if (!handler) throw new HttpError(400, `Unknown MCP tool: ${tool}`, 'UNKNOWN_TOOL');

  const mapping = toolToResource[tool];
  if (!mapping) throw new HttpError(400, `Unmapped MCP tool: ${tool}`, 'UNKNOWN_TOOL');
  const [resource, action] = mapping;

  // Row-level scope checks for tools that target a specific row
  if (tool === 'get_product' || tool === 'check_inventory') {
    const p = params.product_id
      ? db.prepare('SELECT * FROM products WHERE id = ?').get(params.product_id)
      : db.prepare('SELECT * FROM products WHERE sku = ?').get(params.sku);
    if (p) assertAccess(req, 'products', 'read', p);
  } else if (tool === 'add_stock') {
    const p = db.prepare('SELECT * FROM products WHERE id = ?').get(params.product_id);
    if (p) assertAccess(req, 'inventory', 'write', p);
  } else if (tool === 'create_order') {
    assertAccess(req, 'orders', 'create', { customer_id: params.customer_id });
  } else if (tool === 'get_order') {
    const order = orderService.getOrderById(params.order_id);
    assertAccess(req, 'orders', 'read', order);
  } else {
    // Generic scope check (resource + action only, filter must match empty object = allow if no filter)
    assertAccess(req, resource, action, {});
  }

  try {
    const result = handler(params);
    // Filter list results by scope if applicable
    if (tool === 'search_products' && Array.isArray(result)) {
      const filtered = result.filter((r) => {
        const full = db.prepare('SELECT * FROM products WHERE id = ?').get(r.id);
        return require('../middleware/scope').canAccess(req, 'products', 'read', full);
      });
      return res.json({ success: true, tool, result: filtered });
    }
    res.json({ success: true, tool, result });
  } catch (e) {
    if (e instanceof HttpError) return res.status(e.status).json(fail(e.message, e.code, e.details));
    throw e;
  }
});

module.exports = router;