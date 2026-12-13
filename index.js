const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ============================================================
// Helpers
// ============================================================
const ok = (res, data, message = 'Operation completed successfully') =>
  res.json({ success: true, message, data });

const created = (res, data, message = 'Resource created') =>
  res.status(201).json({ success: true, message, data });

const err = (res, status, message, code = 'ERROR', details = null) =>
  res.status(status).json({ success: false, message, error: { code, details } });

const paginate = (req, list) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const start = (page - 1) * limit;
  return {
    data: list.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: list.length,
      total_pages: Math.ceil(list.length / limit) || 1,
    },
  };
};

const now = () => new Date().toISOString();

// ============================================================
// Mock Data Store (in-memory)
// ============================================================
const db = {
  users: [
    { id: 1, name: 'Admin', email: 'admin@example.com', password: 'password123', role: 'admin', active: true, created_at: now() },
    { id: 2, name: 'Cashier', email: 'cashier@example.com', password: 'password123', role: 'staff', active: true, created_at: now() },
  ],
  roles: [
    { id: 1, name: 'admin', description: 'Full access' },
    { id: 2, name: 'staff', description: 'Limited access' },
  ],
  categories: [
    { id: 1, name: 'General', description: 'General products', parent_id: null },
    { id: 2, name: 'Electronics', description: 'Electronic products', parent_id: null },
  ],
  products: [
    { id: 101, name: 'Wireless Mouse', sku: 'WM-001', description: 'Wireless optical mouse', category_id: 2, price: 1500, cost_price: 900, stock_quantity: 50, min_stock: 10, unit: 'piece', status: 'active', created_at: now() },
    { id: 102, name: 'USB Keyboard', sku: 'KB-002', description: 'Standard USB keyboard', category_id: 2, price: 500, cost_price: 300, stock_quantity: 5, min_stock: 10, unit: 'piece', status: 'active', created_at: now() },
    { id: 103, name: 'HDMI Cable', sku: 'HC-003', description: '2m HDMI cable', category_id: 2, price: 300, cost_price: 150, stock_quantity: 0, min_stock: 5, unit: 'piece', status: 'active', created_at: now() },
  ],
  suppliers: [
    { id: 1, name: 'ABC Electronics', email: 'sales@abc.com', phone: '+923001234567', address: 'Karachi, Pakistan', contact_person: 'Ali' },
  ],
  customers: [
    { id: 12, name: 'Ahmed Khan', email: 'ahmed@example.com', phone: '+923001112233', address: 'Karachi, Pakistan', active: true, created_at: now() },
    { id: 13, name: 'Sara Ali', email: 'sara@example.com', phone: '+923004445566', address: 'Lahore, Pakistan', active: true, created_at: now() },
  ],
  orders: [
    {
      id: 1001, order_number: 'ORD-1001', customer_id: 12, subtotal: 3500, discount: 0, total: 3500,
      status: 'pending', notes: 'Deliver in the evening', created_at: now(),
      items: [
        { product_id: 101, quantity: 2, unit_price: 1500, subtotal: 3000 },
        { product_id: 102, quantity: 1, unit_price: 500, subtotal: 500 },
      ],
    },
  ],
  appointments: [
    {
      id: 201, customer_id: 12, employee_id: 5, title: 'Business Consultation',
      description: 'Discuss product requirements', start_time: '2026-12-10T10:00:00+05:00',
      end_time: '2026-12-10T10:30:00+05:00', status: 'scheduled', notes: 'First meeting',
    },
  ],
  employees: [
    { id: 5, name: 'John Doe', role: 'Consultant', email: 'john@example.com', phone: '+923007778899', active: true },
  ],
  inventory_transactions: [
    { id: 501, product_id: 101, transaction_type: 'stock_in', quantity: 20, previous_stock: 30, new_stock: 50, reason: 'New supplier shipment', reference: 'PO-1001', created_at: now() },
  ],
  notifications: [
    { id: 1, user_id: 1, title: 'Low stock alert', message: 'USB Keyboard is low on stock', read: false, created_at: now() },
  ],
};

let nextId = (arr) => (arr.length ? Math.max(...arr.map((x) => x.id)) + 1 : 1);

// ============================================================
// 1. Authentication
// ============================================================
app.post('/api/v1/auth/register', (req, res) => {
  const { name, email, password, role = 'staff' } = req.body || {};
  if (!name || !email || !password) return err(res, 422, 'Missing fields', 'VALIDATION_ERROR');
  if (db.users.find((u) => u.email === email)) return err(res, 409, 'Email exists', 'CONFLICT');
  const user = { id: nextId(db.users), name, email, password, role, active: true, created_at: now() };
  db.users.push(user);
  created(res, { id: user.id, name, email, role });
});

app.post('/api/v1/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.users.find((u) => u.email === email && u.password === password);
  if (!user) return err(res, 401, 'Invalid credentials', 'INVALID_CREDENTIALS');
  ok(res, {
    access_token: 'mock_jwt_access_token',
    refresh_token: 'mock_jwt_refresh_token',
    token_type: 'Bearer',
    expires_in: 3600,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  });
});

app.post('/api/v1/auth/logout', (req, res) => ok(res, {}, 'Logged out'));
app.post('/api/v1/auth/refresh', (req, res) =>
  ok(res, { access_token: 'mock_jwt_access_token', expires_in: 3600 })
);
app.get('/api/v1/auth/me', (req, res) => {
  const u = db.users[0];
  ok(res, { id: u.id, name: u.name, email: u.email, role: u.role });
});
app.post('/api/v1/auth/forgotpassword', (req, res) => ok(res, {}, 'Reset email sent'));
app.post('/api/v1/auth/reset-password', (req, res) => ok(res, {}, 'Password reset'));
app.patch('/api/v1/auth/changepassword', (req, res) => ok(res, {}, 'Password changed'));

// ============================================================
// 2. Users & Roles
// ============================================================
app.get('/api/v1/users', (req, res) => ok(res, db.users.map(({ password, ...u }) => u)));
app.post('/api/v1/users', (req, res) => {
  const user = { id: nextId(db.users), active: true, created_at: now(), ...req.body };
  db.users.push(user);
  created(res, user);
});
app.get('/api/v1/users/:id', (req, res) => {
  const u = db.users.find((x) => x.id === +req.params.id);
  if (!u) return err(res, 404, 'User not found', 'NOT_FOUND');
  const { password, ...safe } = u;
  ok(res, safe);
});
app.put('/api/v1/users/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.patch('/api/v1/users/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/users/:id', (req, res) => ok(res, {}, 'User deactivated'));
app.get('/api/v1/roles', (req, res) => ok(res, db.roles));
app.post('/api/v1/roles', (req, res) => {
  const role = { id: nextId(db.roles), ...req.body };
  db.roles.push(role);
  created(res, role);
});
app.get('/api/v1/roles/:id', (req, res) => {
  const r = db.roles.find((x) => x.id === +req.params.id);
  if (!r) return err(res, 404, 'Role not found', 'NOT_FOUND');
  ok(res, r);
});
app.patch('/api/v1/roles/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/roles/:id', (req, res) => ok(res, {}, 'Role deleted'));
app.put('/api/v1/users/:id/roles', (req, res) => ok(res, { user_id: +req.params.id, roles: req.body.roles || [] }));

// ============================================================
// 3. Products
// ============================================================
app.get('/api/v1/products', (req, res) => {
  let list = [...db.products];
  if (req.query.search) list = list.filter((p) => p.name.toLowerCase().includes(req.query.search.toLowerCase()));
  if (req.query.category_id) list = list.filter((p) => p.category_id === +req.query.category_id);
  if (req.query.status) list = list.filter((p) => p.status === req.query.status);
  if (req.query.min_price) list = list.filter((p) => p.price >= +req.query.min_price);
  if (req.query.max_price) list = list.filter((p) => p.price <= +req.query.max_price);
  if (req.query.sort_by) {
    const dir = req.query.order === 'desc' ? -1 : 1;
    list.sort((a, b) => (a[req.query.sort_by] > b[req.query.sort_by] ? dir : -dir));
  }
  const { data, pagination } = paginate(req, list);
  res.json({ success: true, data, pagination });
});
app.post('/api/v1/products', (req, res) => {
  const b = req.body || {};
  const product = {
    id: nextId(db.products), name: b.name, sku: b.sku, description: b.description,
    category_id: b.category_id, price: b.price, cost_price: b.cost_price,
    stock_quantity: b.initial_stock || 0, min_stock: b.min_stock || 0,
    unit: b.unit || 'piece', status: 'active', created_at: now(),
  };
  db.products.push(product);
  created(res, product);
});
app.get('/api/v1/products/search', (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  ok(res, db.products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)));
});
app.get('/api/v1/products/sku/:sku', (req, res) => {
  const p = db.products.find((x) => x.sku === req.params.sku);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  ok(res, p);
});
app.get('/api/v1/products/:id', (req, res) => {
  const p = db.products.find((x) => x.id === +req.params.id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  ok(res, p);
});
app.put('/api/v1/products/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.patch('/api/v1/products/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/products/:id', (req, res) => ok(res, {}, 'Product deleted'));
app.get('/api/v1/products/:id/history', (req, res) =>
  ok(res, db.inventory_transactions.filter((t) => t.product_id === +req.params.id))
);
app.patch('/api/v1/products/:id/status', (req, res) => {
  const p = db.products.find((x) => x.id === +req.params.id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  p.status = req.body.status || p.status;
  ok(res, p);
});

// ============================================================
// 4. Categories
// ============================================================
app.get('/api/v1/categories', (req, res) => ok(res, db.categories));
app.post('/api/v1/categories', (req, res) => {
  const c = { id: nextId(db.categories), parent_id: null, ...req.body };
  db.categories.push(c);
  created(res, c);
});
app.get('/api/v1/categories/:id', (req, res) => {
  const c = db.categories.find((x) => x.id === +req.params.id);
  if (!c) return err(res, 404, 'Category not found', 'NOT_FOUND');
  ok(res, c);
});
app.put('/api/v1/categories/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/categories/:id', (req, res) => ok(res, {}, 'Category deleted'));
app.get('/api/v1/categories/:id/products', (req, res) =>
  ok(res, db.products.filter((p) => p.category_id === +req.params.id))
);

// ============================================================
// 5. Inventory
// ============================================================
app.get('/api/v1/inventory', (req, res) => ok(res, db.products.map((p) => ({
  product_id: p.id, name: p.name, sku: p.sku, stock_quantity: p.stock_quantity, min_stock: p.min_stock,
}))));
app.get('/api/v1/inventory/low-stock', (req, res) => {
  const low = db.products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock)
    .map((p) => ({ product_id: p.id, name: p.name, current_stock: p.stock_quantity, minimum_stock: p.min_stock, status: 'low_stock' }));
  ok(res, low);
});
app.get('/api/v1/inventory/out-of-stock', (req, res) => {
  const out = db.products.filter((p) => p.stock_quantity === 0)
    .map((p) => ({ product_id: p.id, name: p.name, current_stock: 0, status: 'out_of_stock' }));
  ok(res, out);
});
app.get('/api/v1/inventory/summary', (req, res) => ok(res, {
  total_products: db.products.length,
  total_stock_units: db.products.reduce((s, p) => s + p.stock_quantity, 0),
  low_stock_count: db.products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
  out_of_stock_count: db.products.filter((p) => p.stock_quantity === 0).length,
}));
app.get('/api/v1/inventory/transactions', (req, res) => ok(res, db.inventory_transactions));
app.get('/api/v1/inventory/transactions/:id', (req, res) => {
  const t = db.inventory_transactions.find((x) => x.id === +req.params.id);
  if (!t) return err(res, 404, 'Transaction not found', 'NOT_FOUND');
  ok(res, t);
});
app.get('/api/v1/inventory/:product_id/transactions', (req, res) =>
  ok(res, db.inventory_transactions.filter((t) => t.product_id === +req.params.product_id))
);
app.get('/api/v1/inventory/:product_id', (req, res) => {
  const p = db.products.find((x) => x.id === +req.params.product_id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  ok(res, { product_id: p.id, name: p.name, stock_quantity: p.stock_quantity, min_stock: p.min_stock });
});
app.patch('/api/v1/inventory/:product_id', (req, res) => ok(res, { product_id: +req.params.product_id, ...req.body }));

app.post('/api/v1/inventory/stock-in', (req, res) => {
  const { product_id, quantity, reason, reference } = req.body || {};
  const p = db.products.find((x) => x.id === product_id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  const previous_stock = p.stock_quantity;
  p.stock_quantity += quantity;
  const transaction = {
    id: nextId(db.inventory_transactions), product_id, transaction_type: 'stock_in',
    quantity, previous_stock, new_stock: p.stock_quantity, reason, reference, created_at: now(),
  };
  db.inventory_transactions.push(transaction);
  ok(res, {
    transaction_id: transaction.id, product_id, transaction_type: 'stock_in',
    quantity, previous_stock, new_stock: p.stock_quantity,
  });
});

app.post('/api/v1/inventory/stock-out', (req, res) => {
  const { product_id, quantity, reason, reference } = req.body || {};
  const p = db.products.find((x) => x.id === product_id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  if (p.stock_quantity < quantity) return err(res, 400, 'Insufficient stock', 'INSUFFICIENT_STOCK');
  const previous_stock = p.stock_quantity;
  p.stock_quantity -= quantity;
  const transaction = {
    id: nextId(db.inventory_transactions), product_id, transaction_type: 'stock_out',
    quantity, previous_stock, new_stock: p.stock_quantity, reason, reference, created_at: now(),
  };
  db.inventory_transactions.push(transaction);
  ok(res, {
    transaction_id: transaction.id, product_id, transaction_type: 'stock_out',
    quantity, previous_stock, new_stock: p.stock_quantity,
  });
});

app.post('/api/v1/inventory/adjustments', (req, res) => {
  const { product_id, new_quantity, reason } = req.body || {};
  const p = db.products.find((x) => x.id === product_id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  const previous_stock = p.stock_quantity;
  p.stock_quantity = new_quantity;
  db.inventory_transactions.push({
    id: nextId(db.inventory_transactions), product_id, transaction_type: 'adjustment',
    quantity: new_quantity - previous_stock, previous_stock, new_stock: new_quantity,
    reason, reference: null, created_at: now(),
  });
  ok(res, { product_id, previous_stock, new_stock: new_quantity });
});

// ============================================================
// 6. Suppliers
// ============================================================
app.get('/api/v1/suppliers', (req, res) => ok(res, db.suppliers));
app.post('/api/v1/suppliers', (req, res) => {
  const s = { id: nextId(db.suppliers), ...req.body };
  db.suppliers.push(s);
  created(res, s);
});
app.get('/api/v1/suppliers/:id', (req, res) => {
  const s = db.suppliers.find((x) => x.id === +req.params.id);
  if (!s) return err(res, 404, 'Supplier not found', 'NOT_FOUND');
  ok(res, s);
});
app.put('/api/v1/suppliers/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/suppliers/:id', (req, res) => ok(res, {}, 'Supplier deleted'));
app.get('/api/v1/suppliers/:id/products', (req, res) => ok(res, db.products.slice(0, 2)));
app.get('/api/v1/suppliers/:id/transactions', (req, res) => ok(res, db.inventory_transactions));

// ============================================================
// 7. Customers
// ============================================================
app.get('/api/v1/customers', (req, res) => {
  let list = [...db.customers];
  if (req.query.search) list = list.filter((c) => c.name.toLowerCase().includes(req.query.search.toLowerCase()));
  ok(res, list);
});
app.get('/api/v1/customers/search', (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  ok(res, db.customers.filter((c) => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.includes(q)));
});
app.post('/api/v1/customers', (req, res) => {
  const c = { id: nextId(db.customers), active: true, created_at: now(), ...req.body };
  db.customers.push(c);
  created(res, c);
});
app.get('/api/v1/customers/:id', (req, res) => {
  const c = db.customers.find((x) => x.id === +req.params.id);
  if (!c) return err(res, 404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
  ok(res, c);
});
app.put('/api/v1/customers/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.patch('/api/v1/customers/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/customers/:id', (req, res) => ok(res, {}, 'Customer deactivated'));
app.get('/api/v1/customers/:id/orders', (req, res) =>
  ok(res, db.orders.filter((o) => o.customer_id === +req.params.id))
);
app.get('/api/v1/customers/:id/appointments', (req, res) =>
  ok(res, db.appointments.filter((a) => a.customer_id === +req.params.id))
);
app.get('/api/v1/customers/:id/history', (req, res) => ok(res, [
  { type: 'order', ref: 'ORD-1001', date: now() },
  { type: 'appointment', ref: 'APT-201', date: now() },
]));

// ============================================================
// 8. Orders
// ============================================================
app.get('/api/v1/orders', (req, res) => {
  let list = [...db.orders];
  if (req.query.status) list = list.filter((o) => o.status === req.query.status);
  if (req.query.customer_id) list = list.filter((o) => o.customer_id === +req.query.customer_id);
  const { data, pagination } = paginate(req, list);
  res.json({ success: true, data, pagination });
});
app.get('/api/v1/orders/statistics', (req, res) => ok(res, {
  total_orders: db.orders.length,
  pending: db.orders.filter((o) => o.status === 'pending').length,
  confirmed: db.orders.filter((o) => o.status === 'confirmed').length,
  cancelled: db.orders.filter((o) => o.status === 'cancelled').length,
  total_revenue: db.orders.reduce((s, o) => s + o.total, 0),
}));
app.post('/api/v1/orders', (req, res) => {
  const { customer_id, items = [], notes } = req.body || {};
  if (!customer_id) return err(res, 422, 'customer_id required', 'VALIDATION_ERROR');
  let subtotal = 0;
  const orderItems = items.map((i) => {
    const p = db.products.find((x) => x.id === i.product_id);
    const unit_price = p ? p.price : 0;
    const line = unit_price * i.quantity;
    subtotal += line;
    return { product_id: i.product_id, quantity: i.quantity, unit_price, subtotal: line };
  });
  const id = nextId(db.orders);
  const order = {
    id, order_number: `ORD-${id}`, customer_id, subtotal, discount: 0, total: subtotal,
    status: 'pending', notes: notes || null, items: orderItems, created_at: now(),
  };
  db.orders.push(order);
  created(res, order);
});
app.get('/api/v1/orders/:id', (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  if (!o) return err(res, 404, 'Order not found', 'ORDER_NOT_FOUND');
  ok(res, o);
});
app.patch('/api/v1/orders/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/orders/:id', (req, res) => ok(res, {}, 'Order cancelled'));
app.patch('/api/v1/orders/:id/status', (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  if (!o) return err(res, 404, 'Order not found', 'ORDER_NOT_FOUND');
  o.status = req.body.status || o.status;
  ok(res, o);
});
app.get('/api/v1/orders/:id/items', (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  if (!o) return err(res, 404, 'Order not found', 'ORDER_NOT_FOUND');
  ok(res, o.items);
});
app.post('/api/v1/orders/:id/items', (req, res) => ok(res, { order_id: +req.params.id, ...req.body }, 'Item added'));
app.patch('/api/v1/orders/:id/items/:item_id', (req, res) => ok(res, { order_id: +req.params.id, item_id: +req.params.item_id, ...req.body }));
app.delete('/api/v1/orders/:id/items/:item_id', (req, res) => ok(res, {}, 'Item removed'));
app.get('/api/v1/orders/:id/invoice', (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  if (!o) return err(res, 404, 'Order not found', 'ORDER_NOT_FOUND');
  ok(res, { invoice_number: `INV-${o.id}`, order: o, generated_at: now() });
});

// ============================================================
// 9. Appointments
// ============================================================
app.get('/api/v1/appointments', (req, res) => {
  let list = [...db.appointments];
  if (req.query.date) list = list.filter((a) => a.start_time.startsWith(req.query.date));
  if (req.query.status) list = list.filter((a) => a.status === req.query.status);
  if (req.query.employee_id) list = list.filter((a) => a.employee_id === +req.query.employee_id);
  if (req.query.customer_id) list = list.filter((a) => a.customer_id === +req.query.customer_id);
  ok(res, list);
});
app.get('/api/v1/appointments/availability', (req, res) => {
  const date = req.query.date || '2026-12-10';
  const duration = parseInt(req.query.duration) || 30;
  ok(res, {
    date,
    available_slots: [
      { start_time: `${date}T10:00:00+05:00`, end_time: `${date}T10:${String(duration).padStart(2, '0')}:00+05:00` },
      { start_time: `${date}T11:00:00+05:00`, end_time: `${date}T11:${String(duration).padStart(2, '0')}:00+05:00` },
      { start_time: `${date}T14:00:00+05:00`, end_time: `${date}T14:${String(duration).padStart(2, '0')}:00+05:00` },
    ],
  });
});
app.get('/api/v1/appointments/calendar', (req, res) => ok(res, db.appointments));
app.get('/api/v1/appointments/upcoming', (req, res) =>
  ok(res, db.appointments.filter((a) => a.status === 'scheduled'))
);
app.get('/api/v1/appointments/today', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  ok(res, db.appointments.filter((a) => a.start_time.startsWith(today)));
});
app.post('/api/v1/appointments', (req, res) => {
  const { customer_id, employee_id, title, description, start_time, end_time, notes } = req.body || {};
  if (!customer_id || !start_time || !end_time) return err(res, 422, 'Missing fields', 'VALIDATION_ERROR');
  const conflict = db.appointments.find(
    (a) => a.employee_id === employee_id && a.status === 'scheduled' && a.start_time === start_time
  );
  if (conflict) return err(res, 409, 'Time slot already booked', 'SLOT_CONFLICT');
  const apt = {
    id: nextId(db.appointments), customer_id, employee_id, title, description,
    start_time, end_time, status: 'scheduled', notes: notes || null,
  };
  db.appointments.push(apt);
  created(res, apt);
});
app.get('/api/v1/appointments/:id', (req, res) => {
  const a = db.appointments.find((x) => x.id === +req.params.id);
  if (!a) return err(res, 404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  ok(res, a);
});
app.put('/api/v1/appointments/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.patch('/api/v1/appointments/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/appointments/:id', (req, res) => ok(res, {}, 'Appointment cancelled'));
app.patch('/api/v1/appointments/:id/status', (req, res) => {
  const a = db.appointments.find((x) => x.id === +req.params.id);
  if (!a) return err(res, 404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  a.status = req.body.status || a.status;
  ok(res, a);
});
app.post('/api/v1/appointments/:id/reschedule', (req, res) =>
  ok(res, { id: +req.params.id, ...req.body, status: 'scheduled' }, 'Appointment rescheduled')
);
app.post('/api/v1/appointments/:id/confirm', (req, res) => {
  const a = db.appointments.find((x) => x.id === +req.params.id);
  if (!a) return err(res, 404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  a.status = 'confirmed';
  ok(res, a);
});
app.post('/api/v1/appointments/:id/cancel', (req, res) => {
  const a = db.appointments.find((x) => x.id === +req.params.id);
  if (!a) return err(res, 404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  a.status = 'cancelled';
  ok(res, a);
});

// ============================================================
// 10. Employees
// ============================================================
app.get('/api/v1/employees', (req, res) => ok(res, db.employees));
app.post('/api/v1/employees', (req, res) => {
  const e = { id: nextId(db.employees), active: true, ...req.body };
  db.employees.push(e);
  created(res, e);
});
app.get('/api/v1/employees/:id', (req, res) => {
  const e = db.employees.find((x) => x.id === +req.params.id);
  if (!e) return err(res, 404, 'Employee not found', 'NOT_FOUND');
  ok(res, e);
});
app.put('/api/v1/employees/:id', (req, res) => ok(res, { id: +req.params.id, ...req.body }));
app.delete('/api/v1/employees/:id', (req, res) => ok(res, {}, 'Employee deactivated'));
app.get('/api/v1/employees/:id/appointments', (req, res) =>
  ok(res, db.appointments.filter((a) => a.employee_id === +req.params.id))
);
app.get('/api/v1/employees/:id/availability', (req, res) => ok(res, { employee_id: +req.params.id, available: true }));
app.get('/api/v1/employees/:id/schedule', (req, res) => ok(res, { employee_id: +req.params.id, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] }));
app.put('/api/v1/employees/:id/working-hours', (req, res) => ok(res, { employee_id: +req.params.id, ...req.body }));

// ============================================================
// 11. Dashboard & Reports
// ============================================================
app.get('/api/v1/dashboard', (req, res) => ok(res, {
  total_products: db.products.length,
  total_customers: db.customers.length,
  total_orders: db.orders.length,
  pending_orders: db.orders.filter((o) => o.status === 'pending').length,
  low_stock_products: db.products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
  today_appointments: db.appointments.filter((a) => a.start_time.startsWith(new Date().toISOString().slice(0, 10))).length,
  upcoming_appointments: db.appointments.filter
  upcoming_appointments: db.appointments.filter((a) => a.status === 'scheduled').length,
}));

app.get('/api/v1/dashboard/inventory', (req, res) => ok(res, {
  total_products: db.products.length,
  total_stock_units: db.products.reduce((s, p) => s + p.stock_quantity, 0),
  low_stock: db.products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
  out_of_stock: db.products.filter((p) => p.stock_quantity === 0).length,
}));

app.get('/api/v1/dashboard/orders', (req, res) => ok(res, {
  total: db.orders.length,
  pending: db.orders.filter((o) => o.status === 'pending').length,
  confirmed: db.orders.filter((o) => o.status === 'confirmed').length,
  total_revenue: db.orders.reduce((s, o) => s + o.total, 0),
}));

app.get('/api/v1/dashboard/appointments', (req, res) => ok(res, {
  total: db.appointments.length,
  scheduled: db.appointments.filter((a) => a.status === 'scheduled').length,
  cancelled: db.appointments.filter((a) => a.status === 'cancelled').length,
}));

app.get('/api/v1/reports/inventory', (req, res) => ok(res, db.products));
app.get('/api/v1/reports/sales', (req, res) => ok(res, db.orders));
app.get('/api/v1/reports/orders', (req, res) => ok(res, db.orders));
app.get('/api/v1/reports/appointments', (req, res) => ok(res, db.appointments));
app.get('/api/v1/reports/customers', (req, res) => ok(res, db.customers));

// ============================================================
// 12. Notifications
// ============================================================
app.get('/api/v1/notifications', (req, res) => ok(res, db.notifications));
app.get('/api/v1/notifications/:id', (req, res) => {
  const n = db.notifications.find((x) => x.id === +req.params.id);
  if (!n) return err(res, 404, 'Notification not found', 'NOT_FOUND');
  ok(res, n);
});
app.patch('/api/v1/notifications/readall', (req, res) => {
  db.notifications.forEach((n) => (n.read = true));
  ok(res, {}, 'All marked as read');
});
app.patch('/api/v1/notifications/:id/read', (req, res) => {
  const n = db.notifications.find((x) => x.id === +req.params.id);
  if (!n) return err(res, 404, 'Notification not found', 'NOT_FOUND');
  n.read = true;
  ok(res, n);
});
app.delete('/api/v1/notifications/:id', (req, res) => ok(res, {}, 'Notification deleted'));
app.post('/api/v1/notifications/send', (req, res) => {
  const n = { id: nextId(db.notifications), read: false, created_at: now(), ...req.body };
  db.notifications.push(n);
  created(res, n);
});

// ============================================================
// 13. AI Receptionist
// ============================================================
app.post('/api/v1/ai/chat', (req, res) => ok(res, {
  reply: 'Hello! How can I help you today?',
  intent: 'greeting',
  data: null,
}));
app.post('/api/v1/ai/products/search', (req, res) => {
  const q = (req.body.query || '').toLowerCase();
  const avail = req.body.available_only;
  let list = db.products.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  if (avail) list = list.filter((p) => p.stock_quantity > 0);
  ok(res, list.map((p) => ({ id: p.id, name: p.name, price: p.price, stock_quantity: p.stock_quantity, available: p.stock_quantity > 0 })));
});
app.get('/api/v1/ai/products/:id/availability', (req, res) => {
  const p = db.products.find((x) => x.id === +req.params.id);
  if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
  ok(res, { product_id: p.id, name: p.name, available: p.stock_quantity > 0, stock_quantity: p.stock_quantity });
});
app.post('/api/v1/ai/orders', (req, res) => ok(res, { id: 1002, order_number: 'ORD-1002', status: 'pending', ...req.body }));
app.get('/api/v1/ai/orders/:id', (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  if (!o) return err(res, 404, 'Order not found', 'ORDER_NOT_FOUND');
  ok(res, o);
});
app.post('/api/v1/ai/appointments/availability', (req, res) => {
  const date = req.body.date || '2026-12-10';
  const duration = req.body.duration || 30;
  ok(res, {
    date,
    available_slots: [
      { start_time: `${date}T10:00:00+05:00`, end_time: `${date}T10:${String(duration).padStart(2, '0')}:00+05:00` },
      { start_time: `${date}T11:00:00+05:00`, end_time: `${date}T11:${String(duration).padStart(2, '0')}:00+05:00` },
    ],
  });
});
app.post('/api/v1/ai/appointments', (req, res) => {
  const apt = { id: nextId(db.appointments), status: 'scheduled', ...req.body };
  db.appointments.push(apt);
  created(res, apt);
});
app.get('/api/v1/ai/appointments/:id', (req, res) => {
  const a = db.appointments.find((x) => x.id === +req.params.id);
  if (!a) return err(res, 404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  ok(res, a);
});
app.post('/api/v1/ai/appointments/:id/cancel', (req, res) => {
  const a = db.appointments.find((x) => x.id === +req.params.id);
  if (!a) return err(res, 404, 'Appointment not found', 'APPOINTMENT_NOT_FOUND');
  a.status = 'cancelled';
  ok(res, a);
});
app.get('/api/v1/ai/customers/lookup', (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  ok(res, db.customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)));
});
app.post('/api/v1/ai/customers', (req, res) => {
  const c = { id: nextId(db.customers), active: true, created_at: now(), ...req.body };
  db.customers.push(c);
  created(res, c);
});
app.get('/api/v1/ai/business-info', (req, res) => ok(res, {
  name: 'SIBMS Business',
  address: 'Karachi, Pakistan',
  phone: '+923001234567',
  email: 'info@sibms.com',
  hours: 'Mon-Sat 9:00-18:00',
}));
app.get('/api/v1/ai/services', (req, res) => ok(res, [
  { id: 1, name: 'Business Consultation', duration: 30, price: 0 },
  { id: 2, name: 'Product Demo', duration: 45, price: 0 },
]));

// ============================================================
// 14. MCP
// ============================================================
app.post('/api/v1/mcp', (req, res) => {
  const { method, params } = req.body || {};
  if (method === 'tools/list') {
    return ok(res, {
      tools: [
        'search_products', 'get_product', 'check_inventory', 'add_stock',
        'create_order', 'get_order', 'search_customers', 'create_customer',
        'check_appointment_availability', 'book_appointment',
        'reschedule_appointment', 'cancel_appointment', 'get_business_summary',
      ].map((name) => ({ name, description: name })),
    });
  }
  if (method === 'tools/call') {
    const tool = params?.name;
    if (tool === 'check_inventory') {
      const p = db.products.find((x) => x.id === params.arguments?.product_id || x.sku === params.arguments?.sku);
      if (!p) return err(res, 404, 'Product not found', 'PRODUCT_NOT_FOUND');
      return ok(res, {
        product_id: p.id, product_name: p.name, available_stock: p.stock_quantity,
        minimum_stock: p.min_stock,
        availability: p.stock_quantity === 0 ? 'out_of_stock' : p.stock_quantity <= p.min_stock ? 'low_stock' : 'in_stock',
      });
    }
    return ok(res, { tool, result: 'mock result' });
  }
  err(res, 400, 'Unknown MCP method', 'BAD_REQUEST');
});

// ============================================================
// 404 + Error handlers
// ============================================================
app.use((req, res) => err(res, 404, `Route ${req.method} ${req.path} not found`, 'NOT_FOUND'));

app.use((e, req, res, next) => {
  console.error(e);
  err(res, 500, e.message || 'Internal server error', 'INTERNAL_ERROR');
});

// ============================================================
// Start
// ============================================================
app.listen(PORT, () => {
  console.log(`✅ SIBMS mock API running on http://localhost:${PORT}/api/v1`);
});
