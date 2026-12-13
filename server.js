// server.js
const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('crypto');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const BASE = '/api/v1';

// ============ HELPERS ============
const ok = (data, message = 'Operation completed successfully') => ({
  success: true,
  message,
  data,
});

const err = (message, code = 'ERROR', details = null) => ({
  success: false,
  message,
  error: { code, details },
});

const now = () => new Date().toISOString();

const paginate = (items, query) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 20;
  const total = items.length;
  const start = (page - 1) * limit;
  return {
    success: true,
    data: items.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
    },
  };
};

// ============ IN-MEMORY DATA ============
let users = [
  { id: 1, name: 'Admin', email: 'admin@example.com', password: 'password123', role: 'admin', active: true },
  { id: 2, name: 'Staff User', email: 'staff@example.com', password: 'password123', role: 'staff', active: true },
];

let roles = [
  { id: 1, name: 'admin', description: 'Full access' },
  { id: 2, name: 'staff', description: 'Limited access' },
  { id: 3, name: 'ai_agent', description: 'AI receptionist access' },
];

let categories = [
  { id: 1, name: 'Accessories', description: 'Computer accessories', parent_id: null },
  { id: 2, name: 'Electronics', description: 'Electronic products', parent_id: null },
  { id: 3, name: 'Office Supplies', description: 'Office items', parent_id: null },
];

let products = [
  { id: 101, name: 'Wireless Mouse', sku: 'WM-001', description: 'Wireless optical mouse', category_id: 2, price: 1500, cost_price: 900, stock_quantity: 50, min_stock: 10, unit: 'piece', status: 'active', created_at: '2026-12-08T12:00:00Z' },
  { id: 102, name: 'USB-C Cable', sku: 'UC-002', description: 'USB-C charging cable', category_id: 2, price: 500, cost_price: 200, stock_quantity: 120, min_stock: 20, unit: 'piece', status: 'active', created_at: '2026-12-08T12:00:00Z' },
  { id: 103, name: 'Keyboard', sku: 'KB-003', description: 'Mechanical keyboard', category_id: 2, price: 3500, cost_price: 2000, stock_quantity: 5, min_stock: 10, unit: 'piece', status: 'active', created_at: '2026-12-08T12:00:00Z' },
  { id: 104, name: 'Monitor Stand', sku: 'MS-004', description: 'Adjustable monitor stand', category_id: 1, price: 2500, cost_price: 1200, stock_quantity: 0, min_stock: 5, unit: 'piece', status: 'active', created_at: '2026-12-08T12:00:00Z' },
];

let inventoryTransactions = [
  { id: 501, product_id: 101, transaction_type: 'stock_in', quantity: 20, previous_stock: 30, new_stock: 50, reason: 'New supplier shipment', reference: 'PO-1001', created_at: now() },
];

let suppliers = [
  { id: 1, name: 'ABC Electronics', email: 'sales@abc.com', phone: '+923001234567', address: 'Karachi, Pakistan', contact_person: 'Ali', status: 'active' },
];

let customers = [
  { id: 12, name: 'Ahmed Khan', email: 'ahmed@example.com', phone: '+923001112233', address: 'Karachi, Pakistan', active: true, created_at: now() },
  { id: 13, name: 'Sara Ali', email: 'sara@example.com', phone: '+923004445566', address: 'Lahore, Pakistan', active: true, created_at: now() },
];

let orders = [
  {
    id: 1001, order_number: 'ORD-1001', customer_id: 12, subtotal: 3500, discount: 0, total: 3500,
    status: 'pending', notes: 'Deliver in the evening',
    items: [
      { product_id: 101, quantity: 2, unit_price: 1500, subtotal: 3000 },
      { product_id: 102, quantity: 1, unit_price: 500, subtotal: 500 },
    ],
    created_at: now(),
  },
];

let appointments = [
  {
    id: 201, customer_id: 12, employee_id: 5, title: 'Business Consultation',
    description: 'Discuss product requirements',
    start_time: '2026-12-10T10:00:00+05:00', end_time: '2026-12-10T10:30:00+05:00',
    status: 'scheduled', notes: 'First meeting', created_at: now(),
  },
];

let employees = [
  { id: 5, name: 'Dr. Smith', email: 'smith@example.com', role: 'consultant', active: true },
  { id: 6, name: 'Jane Doe', email: 'jane@example.com', role: 'receptionist', active: true },
];

let notifications = [
  { id: 1, user_id: 1, title: 'Low Stock Alert', message: 'Keyboard is running low', read: false, created_at: now() },
  { id: 2, user_id: 1, title: 'New Order', message: 'Order ORD-1001 received', read: false, created_at: now() },
];

let aiChatLogs = [];

// ============ AUTH ============
app.post(`${BASE}/auth/register`, (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json(err('Name, email and password are required', 'VALIDATION_ERROR'));
  }
  if (users.find(u => u.email === email)) {
    return res.status(409).json(err('Email already registered', 'EMAIL_EXISTS'));
  }
  const user = { id: users.length + 1, name, email, password, role: 'staff', active: true };
  users.push(user);
  res.status(201).json(ok({ id: user.id, name, email, role: user.role }, 'User registered'));
});

app.post(`${BASE}/auth/login`, (req, res) => {
  const { email, password } = req.body;
  const user = users.find(u => u.email === email && u.password === password && u.active);
  if (!user) {
    return res.status(401).json(err('Invalid email or password', 'INVALID_CREDENTIALS'));
  }
  res.json(ok({
    access_token: 'mock_access_token_' + user.id,
    refresh_token: 'mock_refresh_token_' + user.id,
    token_type: 'Bearer',
    expires_in: 3600,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  }));
});

app.post(`${BASE}/auth/logout`, (req, res) => {
  res.json(ok(null, 'Logged out successfully'));
});

app.post(`${BASE}/auth/refresh`, (req, res) => {
  const { refresh_token } = req.body;
  if (!refresh_token) {
    return res.status(400).json(err('refresh_token is required', 'VALIDATION_ERROR'));
  }
  res.json(ok({
    access_token: 'mock_new_access_token',
    refresh_token: 'mock_new_refresh_token',
    token_type: 'Bearer',
    expires_in: 3600,
  }));
});

app.get(`${BASE}/auth/me`, (req, res) => {
  const userId = 1; // mock authenticated user
  const user = users.find(u => u.id === userId);
  if (!user) return res.status(401).json(err('Unauthorized', 'UNAUTHORIZED'));
  res.json(ok({ id: user.id, name: user.name, email: user.email, role: user.role }));
});

app.post(`${BASE}/auth/forgotpassword`, (req, res) => {
  res.json(ok(null, 'Password reset link sent to email'));
});

app.post(`${BASE}/auth/reset-password`, (req, res) => {
  res.json(ok(null, 'Password reset successfully'));
});

app.patch(`${BASE}/auth/changepassword`, (req, res) => {
  res.json(ok(null, 'Password changed successfully'));
});

// ============ USERS & ROLES ============
app.get(`${BASE}/users`, (req, res) => {
  const search = (req.query.search || '').toLowerCase();
  const filtered = users
    .filter(u => !search || u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search))
    .map(({ password, ...u }) => u);
  res.json(paginate(filtered, req.query));
});

app.post(`${BASE}/users`, (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email) return res.status(400).json(err('Name and email required', 'VALIDATION_ERROR'));
  const user = { id: users.length + 1, name, email, password: password || 'password123', role: role || 'staff', active: true };
  users.push(user);
  const { password: _, ...safe } = user;
  res.status(201).json(ok(safe, 'User created'));
});

app.get(`${BASE}/users/:id`, (req, res) => {
  const user = users.find(u => u.id === parseInt(req.params.id));
  if (!user) return res.status(404).json(err('User not found', 'USER_NOT_FOUND'));
  const { password, ...safe } = user;
  res.json(ok(safe));
});

app.put(`${BASE}/users/:id`, (req, res) => {
  const idx = users.findIndex(u => u.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('User not found', 'USER_NOT_FOUND'));
  users[idx] = { ...users[idx], ...req.body };
  const { password, ...safe } = users[idx];
  res.json(ok(safe, 'User replaced'));
});

app.patch(`${BASE}/users/:id`, (req, res) => {
  const idx = users.findIndex(u => u.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('User not found', 'USER_NOT_FOUND'));
  users[idx] = { ...users[idx], ...req.body };
  const { password, ...safe } = users[idx];
  res.json(ok(safe, 'User updated'));
});

app.delete(`${BASE}/users/:id`, (req, res) => {
  const idx = users.findIndex(u => u.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('User not found', 'USER_NOT_FOUND'));
  users[idx].active = false;
  res.status(204).send();
});

app.get(`${BASE}/roles`, (req, res) => res.json(ok(roles)));
app.post(`${BASE}/roles`, (req, res) => {
  const role = { id: roles.length + 1, ...req.body };
  roles.push(role);
  res.status(201).json(ok(role, 'Role created'));
});
app.get(`${BASE}/roles/:id`, (req, res) => {
  const role = roles.find(r => r.id === parseInt(req.params.id));
  if (!role) return res.status(404).json(err('Role not found', 'ROLE_NOT_FOUND'));
  res.json(ok(role));
});
app.patch(`${BASE}/roles/:id`, (req, res) => {
  const idx = roles.findIndex(r => r.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Role not found', 'ROLE_NOT_FOUND'));
  roles[idx] = { ...roles[idx], ...req.body };
  res.json(ok(roles[idx]));
});
app.delete(`${BASE}/roles/:id`, (req, res) => {
  roles = roles.filter(r => r.id !== parseInt(req.params.id));
  res.status(204).send();
});
app.put(`${BASE}/users/:id/roles`, (req, res) => {
  const user = users.find(u => u.id === parseInt(req.params.id));
  if (!user) return res.status(404).json(err('User not found', 'USER_NOT_FOUND'));
  user.roles = req.body.roles || req.body;
  res.json(ok(user, 'Roles assigned'));
});

// ============ PRODUCTS ============
app.get(`${BASE}/products`, (req, res) => {
  const { search, category_id, status, min_price, max_price } = req.query;
  let filtered = [...products];
  if (search) filtered = filtered.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase()));
  if (category_id) filtered = filtered.filter(p => p.category_id === parseInt(category_id));
  if (status) filtered = filtered.filter(p => p.status === status);
  if (min_price) filtered = filtered.filter(p => p.price >= parseFloat(min_price));
  if (max_price) filtered = filtered.filter(p => p.price <= parseFloat(max_price));
  res.json(paginate(filtered, req.query));
});

app.post(`${BASE}/products`, (req, res) => {
  const { name, sku, description, category_id, price, cost_price, initial_stock, min_stock, unit } = req.body;
  if (!name || !sku) return res.status(400).json(err('Name and SKU required', 'VALIDATION_ERROR'));
  const product = {
    id: Math.max(...products.map(p => p.id), 0) + 1,
    name, sku, description: description || '',
    category_id: category_id || null,
    price: price || 0, cost_price: cost_price || 0,
    stock_quantity: initial_stock || 0, min_stock: min_stock || 0,
    unit: unit || 'piece', status: 'active', created_at: now(),
  };
  products.push(product);
  res.status(201).json(ok(product, 'Product created'));
});

app.get(`${BASE}/products/search`, (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  const results = products.filter(p => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  res.json(ok(results));
});

app.get(`${BASE}/products/sku/:sku`, (req, res) => {
  const product = products.find(p => p.sku === req.params.sku);
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  res.json(ok(product));
});

app.get(`${BASE}/products/:id/history`, (req, res) => {
  const id = parseInt(req.params.id);
  const history = inventoryTransactions.filter(t => t.product_id === id);
  res.json(ok(history));
});

app.patch(`${BASE}/products/:id/status`, (req, res) => {
  const idx = products.findIndex(p => p.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  products[idx].status = req.body.status;
  res.json(ok(products[idx], 'Status updated'));
});

app.get(`${BASE}/products/:id`, (req, res) => {
  const product = products.find(p => p.id === parseInt(req.params.id));
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  res.json(ok(product));
});

app.put(`${BASE}/products/:id`, (req, res) => {
  const idx = products.findIndex(p => p.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  products[idx] = { ...products[idx], ...req.body };
  res.json(ok(products[idx], 'Product replaced'));
});

app.patch(`${BASE}/products/:id`, (req, res) => {
  const idx = products.findIndex(p => p.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  products[idx] = { ...products[idx], ...req.body };
  res.json(ok(products[idx], 'Product updated'));
});

app.delete(`${BASE}/products/:id`, (req, res) => {
  const idx = products.findIndex(p => p.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  products.splice(idx, 1);
  res.status(204).send();
});

// ============ CATEGORIES ============
app.get(`${BASE}/categories`, (req, res) => res.json(ok(categories)));
app.post(`${BASE}/categories`, (req, res) => {
  const cat = { id: categories.length + 1, name: req.body.name, description: req.body.description || '', parent_id: req.body.parent_id || null };
  categories.push(cat);
  res.status(201).json(ok(cat, 'Category created'));
});
app.get(`${BASE}/categories/:id`, (req, res) => {
  const cat = categories.find(c => c.id === parseInt(req.params.id));
  if (!cat) return res.status(404).json(err('Category not found', 'CATEGORY_NOT_FOUND'));
  res.json(ok(cat));
});
app.put(`${BASE}/categories/:id`, (req, res) => {
  const idx = categories.findIndex(c => c.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Category not found', 'CATEGORY_NOT_FOUND'));
  categories[idx] = { ...categories[idx], ...req.body };
  res.json(ok(categories[idx]));
});
app.delete(`${BASE}/categories/:id`, (req, res) => {
  categories = categories.filter(c => c.id !== parseInt(req.params.id));
  res.status(204).send();
});
app.get(`${BASE}/categories/:id/products`, (req, res) => {
  const id = parseInt(req.params.id);
  res.json(ok(products.filter(p => p.category_id === id)));
});

// ============ INVENTORY ============
app.get(`${BASE}/inventory`, (req, res) => {
  const { low_stock, out_of_stock } = req.query;
  let items = products.map(p => ({
    product_id: p.id, name: p.name, sku: p.sku,
    current_stock: p.stock_quantity, minimum_stock: p.min_stock,
    status: p.stock_quantity === 0 ? 'out_of_stock' : p.stock_quantity <= p.min_stock ? 'low_stock' : 'in_stock',
  }));
  if (low_stock === 'true') items = items.filter(i => i.status === 'low_stock');
  if (out_of_stock === 'true') items = items.filter(i => i.status === 'out_of_stock');
  res.json(paginate(items, req.query));
});

app.get(`${BASE}/inventory/low-stock`, (req, res) => {
  const low = products.filter(p => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).map(p => ({
    product_id: p.id, name: p.name, current_stock: p.stock_quantity, minimum_stock: p.min_stock, status: 'low_stock',
  }));
  res.json(ok(low));
});

app.get(`${BASE}/inventory/out-of-stock`, (req, res) => {
  const out = products.filter(p => p.stock_quantity === 0).map(p => ({
    product_id: p.id, name: p.name, current_stock: 0, minimum_stock: p.min_stock, status: 'out_of_stock',
  }));
  res.json(ok(out));
});

app.get(`${BASE}/inventory/summary`, (req, res) => {
  res.json(ok({
    total_products: products.length,
    total_stock_value: products.reduce((s, p) => s + p.stock_quantity * p.cost_price, 0),
    low_stock_count: products.filter(p => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
    out_of_stock_count: products.filter(p => p.stock_quantity === 0).length,
    in_stock_count: products.filter(p => p.stock_quantity > p.min_stock).length,
  }));
});

app.get(`${BASE}/inventory/transactions`, (req, res) => {
  res.json(paginate(inventoryTransactions, req.query));
});

app.get(`${BASE}/inventory/transactions/:id`, (req, res) => {
  const tx = inventoryTransactions.find(t => t.id === parseInt(req.params.id));
  if (!tx) return res.status(404).json(err('Transaction not found', 'TRANSACTION_NOT_FOUND'));
  res.json(ok(tx));
});

app.post(`${BASE}/inventory/stock-in`, (req, res) => {
  const { product_id, quantity, reason, reference } = req.body;
  const product = products.find(p => p.id === product_id);
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  if (!quantity || quantity <= 0) return res.status(400).json(err('Quantity must be positive', 'VALIDATION_ERROR'));
  const prev = product.stock_quantity;
  product.stock_quantity += quantity;
  const tx = {
    id: inventoryTransactions.length + 501, product_id, transaction_type: 'stock_in',
    quantity, previous_stock: prev, new_stock: product.stock_quantity,
    reason: reason || '', reference: reference || '', created_at: now(),
  };
  inventoryTransactions.push(tx);
  res.status(201).json(ok(tx, 'Stock added'));
});

app.post(`${BASE}/inventory/stock-out`, (req, res) => {
  const { product_id, quantity, reason, reference } = req.body;
  const product = products.find(p => p.id === product_id);
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  if (!quantity || quantity <= 0) return res.status(400).json(err('Quantity must be positive', 'VALIDATION_ERROR'));
  if (product.stock_quantity < quantity) return res.status(400).json(err('Insufficient stock', 'INSUFFICIENT_STOCK'));
  const prev = product.stock_quantity;
  product.stock_quantity -= quantity;
  const tx = {
    id: inventoryTransactions.length + 501, product_id, transaction_type: 'stock_out',
    quantity, previous_stock: prev, new_stock: product.stock_quantity,
    reason: reason || '', reference: reference || '', created_at: now(),
  };
  inventoryTransactions.push(tx);
  res.status(201).json(ok(tx, 'Stock removed'));
});

app.post(`${BASE}/inventory/adjustments`, (req, res) => {
  const { product_id, new_quantity, reason } = req.body;
  const product = products.find(p => p.id === product_id);
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  if (new_quantity < 0) return res.status(400).json(err('Stock cannot be negative', 'VALIDATION_ERROR'));
  const prev = product.stock_quantity;
  product.stock_quantity = new_quantity;
  const tx = {
    id: inventoryTransactions.length + 501, product_id, transaction_type: 'adjustment',
    quantity: new_quantity - prev, previous_stock: prev, new_stock: new_quantity,
    reason: reason || 'Manual adjustment', reference: '', created_at: now(),
  };
  inventoryTransactions.push(tx);
  res.status(201).json(ok(tx, 'Stock adjusted'));
});

app.get(`${BASE}/inventory/:product_id/transactions`, (req, res) => {
  const id = parseInt(req.params.product_id);
  res.json(ok(inventoryTransactions.filter(t => t.product_id === id)));
});

app.get(`${BASE}/inventory/:product_id`, (req, res) => {
  const product = products.find(p => p.id === parseInt(req.params.product_id));
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  res.json(ok({
    product_id: product.id, name: product.name, current_stock: product.stock_quantity,
    minimum_stock: product.min_stock,
    status: product.stock_quantity === 0 ? 'out_of_stock' : product.stock_quantity <= product.min_stock ? 'low_stock' : 'in_stock',
  }));
});

app.patch(`${BASE}/inventory/:product_id`, (req, res) => {
  const product = products.find(p => p.id === parseInt(req.params.product_id));
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  if (req.body.min_stock !== undefined) product.min_stock = req.body.min_stock;
  res.json(ok({ product_id: product.id, minimum_stock: product.min_stock }, 'Stock settings updated'));
});

// ============ SUPPLIERS ============
app.get(`${BASE}/suppliers`, (req, res) => {
  const search = (req.query.search || '').toLowerCase();
  const filtered = suppliers.filter(s => !search || s.name.toLowerCase().includes(search));
  res.json(paginate(filtered, req.query));
});
app.post(`${BASE}/suppliers`, (req, res) => {
  const supplier = { id: suppliers.length + 1, ...req.body, status: 'active' };
  suppliers.push(supplier);
  res.status(201).json(ok(supplier, 'Supplier created'));
});
app.get(`${BASE}/suppliers/:id`, (req, res) => {
  const s = suppliers.find(s => s.id === parseInt(req.params.id));
  if (!s) return res.status(404).json(err('Supplier not found', 'SUPPLIER_NOT_FOUND'));
  res.json(ok(s));
});
app.put(`${BASE}/suppliers/:id`, (req, res) => {
  const idx = suppliers.findIndex(s => s.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Supplier not found', 'SUPPLIER_NOT_FOUND'));
  suppliers[idx] = { ...suppliers[idx], ...req.body };
  res.json(ok(suppliers[idx]));
});
app.delete(`${BASE}/suppliers/:id`, (req, res) => {
  suppliers = suppliers.filter(s => s.id !== parseInt(req.params.id));
  res.status(204).send();
});
app.get(`${BASE}/suppliers/:id/products`, (req, res) => res.json(ok(products.slice(0, 2))));
app.get(`${BASE}/suppliers/:id/transactions`, (req, res) => res.json(ok([])));

// ============ CUSTOMERS ============
app.get(`${BASE}/customers`, (req, res) => {
  const { search, email, phone } = req.query;
  let filtered = customers.filter(c => c.active);
  if (search) filtered = filtered.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));
  if (email) filtered = filtered.filter(c => c.email === email);
  if (phone) filtered = filtered.filter(c => c.phone === phone);
  res.json(paginate(filtered, req.query));
});

app.post(`${BASE}/customers`, (req, res) => {
  const { name, email, phone, address } = req.body;
  if (!name) return res.status(400).json(err('Name required', 'VALIDATION_ERROR'));
  const customer = { id: Math.max(...customers.map(c => c.id), 0) + 1, name, email: email || '', phone: phone || '', address: address || '', active: true, created_at: now() };
  customers.push(customer);
  res.status(201).json(ok(customer, 'Customer created'));
});

app.get(`${BASE}/customers/search`, (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  const results = customers.filter(c => c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || c.phone.includes(q));
  res.json(ok(results));
});

app.get(`${BASE}/customers/:id/orders`, (req, res) => {
  const id = parseInt(req.params.id);
  res.json(ok(orders.filter(o => o.customer_id === id)));
});
app.get(`${BASE}/customers/:id/appointments`, (req, res) => {
  const id = parseInt(req.params.id);
  res.json(ok(appointments.filter(a => a.customer_id === id)));
});
app.get(`${BASE}/customers/:id/history`, (req, res) => {
  const id = parseInt(req.params.id);
  const cOrders = orders.filter(o => o.customer_id === id);
  const cApts = appointments.filter(a => a.customer_id === id);
  res.json(ok([
    ...cOrders.map(o => ({ type: 'order', id: o.id, date: o.created_at })),
    ...cApts.map(a => ({ type: 'appointment', id: a.id, date: a.start_time })),
  ]));
});

app.get(`${BASE}/customers/:id`, (req, res) => {
  const c = customers.find(c => c.id === parseInt(req.params.id));
  if (!c) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  res.json(ok(c));
});
app.put(`${BASE}/customers/:id`, (req, res) => {
  const idx = customers.findIndex(c => c.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  customers[idx] = { ...customers[idx], ...req.body };
  res.json(ok(customers[idx]));
});
app.patch(`${BASE}/customers/:id`, (req, res) => {
  const idx = customers.findIndex(c => c.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  customers[idx] = { ...customers[idx], ...req.body };
  res.json(ok(customers[idx]));
});
app.delete(`${BASE}/customers/:id`, (req, res) => {
  const idx = customers.findIndex(c => c.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  customers[idx].active = false;
  res.status(204).send();
});

// ============ ORDERS ============
app.get(`${BASE}/orders`, (req, res) => {
  const { status, customer_id } = req.query;
  let filtered = [...orders];
  if (status) filtered = filtered.filter(o => o.status === status);
  if (customer_id) filtered = filtered.filter(o => o.customer_id === parseInt(customer_id));
  res.json(paginate(filtered, req.query));
});

app.get(`${BASE}/orders/statistics`, (req, res) => {
  res.json(ok({
    total_orders: orders.length,
    pending_orders: orders.filter(o => o.status === 'pending').length,
    completed_orders: orders.filter(o => o.status === 'completed').length,
    cancelled_orders: orders.filter(o => o.status === 'cancelled').length,
    total_revenue: orders.filter(o => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0),
  }));
});

app.post(`${BASE}/orders`, (req, res) => {
  const { customer_id, items, notes } = req.body;
  const customer = customers.find(c => c.id === customer_id);
  if (!customer) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  if (!items || items.length === 0) return res.status(400).json(err('Items required', 'VALIDATION_ERROR'));

  // validate stock
  for (const item of items) {
    const product = products.find(p => p.id === item.product_id);
    if (!product) return res.status(404).json(err(`Product ${item.product_id} not found`, 'PRODUCT_NOT_FOUND'));
    if (product.stock_quantity < item.quantity) {
      return res.status(400).json(err(`Insufficient stock for ${product.name}`, 'INSUFFICIENT_STOCK'));
    }
  }

  const orderItems = items.map(item => {
    const product = products.find(p => p.id === item.product_id);
    return {
      product_id: item.product_id, quantity: item.quantity,
      unit_price: product.price, subtotal: item.quantity * product.price,
    };
  });
  const subtotal = orderItems.reduce((s, i) => s + i.subtotal, 0);
  const order = {
    id: Math.max(...orders.map(o => o.id), 1000) + 1,
    order_number: 'ORD-' + (Math.max(...orders.map(o => o.id), 1000) + 1),
    customer_id, subtotal, discount: 0, total: subtotal,
    status: 'pending', items: orderItems, notes: notes || '', created_at: now(),
  };
  orders.push(order);
  res.status(201).json(ok(order, 'Order created'));
});

app.get(`${BASE}/orders/:id/items`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  res.json(ok(order.items));
});
app.post(`${BASE}/orders/:id/items`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  order.items.push(req.body);
  res.status(201).json(ok(order, 'Item added'));
});
app.patch(`${BASE}/orders/:id/items/:item_id`, (req, res) => {
  res.json(ok(null, 'Item updated'));
});
app.delete(`${BASE}/orders/:id/items/:item_id`, (req, res) => {
  res.status(204).send();
});
app.get(`${BASE}/orders/:id/invoice`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  res.json(ok({ invoice_number: 'INV-' + order.id, order, issued_at: now() }));
});
app.patch(`${BASE}/orders/:id/status`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  order.status = req.body.status;
  res.json(ok(order, 'Status updated'));
});
app.get(`${BASE}/orders/:id`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  res.json(ok(order));
});
app.patch(`${BASE}/orders/:id`, (req, res) => {
  const idx = orders.findIndex(o => o.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  orders[idx] = { ...orders[idx], ...req.body };
  res.json(ok(orders[idx]));
});
app.delete(`${BASE}/orders/:id`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  order.status = 'cancelled';
  res.status(204).send();
});

// ============ APPOINTMENTS ============
const generateSlots = (date, duration = 30) => {
  const slots = [];
  for (let h = 9; h < 17; h++) {
    for (let m = 0; m < 60; m += duration) {
      const start = new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:00`);
      const end = new Date(start.getTime() + duration * 60000);
      slots.push({
        start_time: start.toISOString().replace('Z', '+05:00'),
        end_time: end.toISOString().replace('Z', '+05:00'),
      });
    }
  }
  return slots;
};

app.get(`${BASE}/appointments/availability`, (req, res) => {
  const { date, employee_id, duration } = req.query;
  if (!date) return res.status(400).json(err('date is required', 'VALIDATION_ERROR'));
  const slots = generateSlots(date, parseInt(duration) || 30);
  res.json(ok({ date, available_slots: slots }));
});

app.get(`${BASE}/appointments/calendar`, (req, res) => {
  res.json(ok(appointments));
});

app.get(`${BASE}/appointments/upcoming`, (req, res) => {
  res.json(ok(appointments.filter(a => a.status === 'scheduled')));
});
app.get(`${BASE}/appointments/today`, (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.json(ok(appointments.filter(a => a.start_time.startsWith(today))));
});

app.post(`${BASE}/appointments`, (req, res) => {
  const { customer_id, employee_id, title, start_time, end_time, description, notes } = req.body;
  if (!customer_id || !start_time) return res.status(400).json(err('customer_id and start_time required', 'VALIDATION_ERROR'));
  // check conflicts
  const conflict = appointments.find(a =>
    a.employee_id === employee_id && a.status === 'scheduled' &&
    ((a.start_time <= start_time && a.end_time > start_time) ||
     (a.start_time < end_time && a.end_time >= end_time) ||
     (a.start_time >= start_time && a.end_time <= end_time))
  );
  if (conflict) return res.status(409).json(err('Time slot already booked', 'DOUBLE_BOOKING'));
  const apt = {
    id: Math.max(...appointments.map(a => a.id), 200) + 1,
    customer_id, employee_id, title, description: description || '',
    start_time, end_time, status: 'scheduled', notes: notes || '', created_at: now(),
  };
  appointments.push(apt);
  res.status(201).json(ok(apt, 'Appointment created'));
});

app.patch(`${BASE}/appointments/:id/status`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  apt.status = req.body.status;
  res.json(ok(apt, 'Status updated'));
});
app.post(`${BASE}/appointments/:id/reschedule`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  apt.start_time = req.body.start_time;
  apt.end_time = req.body.end_time;
  apt.status = 'scheduled';
  res.json(ok(apt, 'Appointment rescheduled'));
});
app.post(`${BASE}/appointments/:id/confirm`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  apt.status = 'confirmed';
  res.json(ok(apt, 'Appointment confirmed'));
});
app.post(`${BASE}/appointments/:id/cancel`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  apt.status = 'cancelled';
  res.json(ok(apt, 'Appointment cancelled'));
});

app.get(`${BASE}/appointments/:id`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  res.json(ok(apt));
});
app.put(`${BASE}/appointments/:id`, (req, res) => {
  const idx = appointments.findIndex(a => a.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  appointments[idx] = { ...appointments[idx], ...req.body };
  res.json(ok(appointments[idx]));
});
app.patch(`${BASE}/appointments/:id`, (req, res) => {
  const idx = appointments.findIndex(a => a.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  appointments[idx] = { ...appointments[idx], ...req.body };
  res.json(ok(appointments[idx]));
});
app.delete(`${BASE}/appointments/:id`, (req, res) => {
  const idx = appointments.findIndex(a => a.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  appointments[idx].status = 'cancelled';
  res.status(204).send();
});
app.get(`${BASE}/appointments`, (req, res) => {
  const { status, customer_id, employee_id } = req.query;
  let filtered = [...appointments];
  if (status) filtered = filtered.filter(a => a.status === status);
  if (customer_id) filtered = filtered.filter(a => a.customer_id === parseInt(customer_id));
  if (employee_id) filtered = filtered.filter(a => a.employee_id === parseInt(employee_id));
  res.json(paginate(filtered, req.query));
});

// ============ EMPLOYEES ============
app.get(`${BASE}/employees`, (req, res) => res.json(paginate(employees, req.query)));
app.post(`${BASE}/employees`, (req, res) => {
  const emp = { id: employees.length + 6, ...req.body, active: true };
  employees.push(emp);
  res.status(201).json(ok(emp, 'Employee created'));
});
app.get(`${BASE}/employees/:id/appointments`, (req, res) => {
  const id = parseInt(req.params.id);
  res.json(ok(appointments.filter(a => a.employee_id === id)));
});
app.get(`${BASE}/employees/:id/availability`, (req, res) => {
  res.json(ok({ employee_id: parseInt(req.params.id), date: req.query.date, available: true, slots: generateSlots(req.query.date || '2026-12-10') }));
});
app.get(`${BASE}/employees/:id/schedule`, (req, res) => {
  res.json(ok({ employee_id: parseInt(req.params.id), schedule: 'Mon-Fri 09:00-17:00' }));
});
app.put(`${BASE}/employees/:id/working-hours`, (req, res) => {
  res.json(ok({ employee_id: parseInt(req.params.id), working_hours: req.body }, 'Working hours set'));
});
app.get(`${BASE}/employees/:id`, (req, res) => {
  const e = employees.find(e => e.id === parseInt(req.params.id));
  if (!e) return res.status(404).json(err('Employee not found', 'EMPLOYEE_NOT_FOUND'));
  res.json(ok(e));
});
app.put(`${BASE}/employees/:id`, (req, res) => {
  const idx = employees.findIndex(e => e.id === parseInt(req.params.id));
  if (idx === -1) return res.status(404).json(err('Employee not found', 'EMPLOYEE_NOT_FOUND'));
  employees[idx] = { ...employees[idx], ...req.body };
  res.json(ok(employees[idx]));
});
app.delete(`${BASE}/employees/:id`, (req, res) => {
  const e = employees.find(e => e.id === parseInt(req.params.id));
  if (!e) return res.status(404).json(err('Employee not found', 'EMPLOYEE_NOT_FOUND'));
  e.active = false;
  res.status(204).send();
});

// ============ DASHBOARD & ANALYTICS ============
app.get(`${BASE}/dashboard`, (req, res) => {
  res.json(ok({
    total_products: products.length,
    total_customers: customers.filter(c => c.active).length,
    total_orders: orders.length,
    pending_orders: orders.filter(o => o.status === 'pending').length,
    low_stock_products: products.filter(p => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length,
    today_appointments: 6,
    upcoming_appointments: appointments.filter(a => a.status === 'scheduled').length,
    total_revenue: orders.filter(o => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0),
  }));
});
app.get(`${BASE}/dashboard/inventory`, (req, res) => {
  res.json(ok({ total_stock_value: products.reduce((s, p) => s + p.stock_quantity * p.cost_price, 0), low_stock: products.filter(p => p.stock_quantity > 0 && p.stock_quantity <= p.min_stock).length, out_of_stock: products.filter(p => p.stock_quantity === 0).length }));
});
app.get(`${BASE}/dashboard/orders`, (req, res) => {
  res.json(ok({ total: orders.length, pending: orders.filter(o => o.status === 'pending').length, completed: orders.filter(o => o.status === 'completed').length, revenue: orders.filter(o => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0) }));
});
app.get(`${BASE}/dashboard/appointments`, (req, res) => {
  res.json(ok({ total: appointments.length, scheduled: appointments.filter(a => a.status === 'scheduled').length, cancelled: appointments.filter(a => a.status === 'cancelled').length }));
});
app.get(`${BASE}/reports/inventory`, (req, res) => res.json(ok({ report: 'inventory', generated_at: now(), products })));
app.get(`${BASE}/reports/sales`, (req, res) => res.json(ok({ report: 'sales', generated_at: now(), total_revenue: orders.reduce((s, o) => s + o.total, 0), orders })));
app.get(`${BASE}/reports/orders`, (req, res) => res.json(ok({ report: 'orders', generated_at: now(), orders })));
app.get(`${BASE}/reports/appointments`, (req, res) => res.json(ok({ report: 'appointments', generated_at: now(), appointments })));
app.get(`${BASE}/reports/customers`, (req, res) => res.json(ok({ report: 'customers', generated_at: now(), customers })));

// ============ NOTIFICATIONS ============
app.get(`${BASE}/notifications`, (req, res) => res.json(paginate(notifications, req.query)));
app.patch(`${BASE}/notifications/readall`, (req, res) => {
  notifications.forEach(n => n.read = true);
  res.json(ok(null, 'All marked as read'));
});
app.get(`${BASE}/notifications/:id`, (req, res) => {
  const n = notifications.find(n => n.id === parseInt(req.params.id));
  if (!n) return res.status(404).json(err('Notification not found', 'NOTIFICATION_NOT_FOUND'));
  res.json(ok(n));
});
app.patch(`${BASE}/notifications/:id/read`, (req, res) => {
  const n = notifications.find(n => n.id === parseInt(req.params.id));
  if (!n) return res.status(404).json(err('Notification not found', 'NOTIFICATION_NOT_FOUND'));
  n.read = true;
  res.json(ok(n, 'Marked as read'));
});
app.delete(`${BASE}/notifications/:id`, (req, res) => {
  notifications = notifications.filter(n => n.id !== parseInt(req.params.id));
  res.status(204).send();
});
app.post(`${BASE}/notifications/send`, (req, res) => {
  const n = { id: notifications.length + 1, user_id: req.body.user_id || 1, title: req.body.title || 'Notification', message: req.body.message || '', read: false, created_at: now() };
  notifications.push(n);
  res.status(201).json(ok(n, 'Notification sent'));
});

// ============ AI RECEPTIONIST ============
app.post(`${BASE}/ai/chat`, (req, res) => {
  const { message, session_id } = req.body;
  const log = { id: aiChatLogs.length + 1, session_id: session_id || uuid(), message, reply: 'Mock AI response: How can I help you today?', created_at: now() };
  aiChatLogs.push(log);
  res.json(ok({ reply: log.reply, session_id: log.session_id }));
});

app.post(`${BASE}/ai/products/search`, (req, res) => {
  const { query, available_only } = req.body;
  const q = (query || '').toLowerCase();
  let results = products.filter(p => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  if (available_only) results = results.filter(p => p.stock_quantity > 0);
  res.json(ok(results.map(p => ({
    id: p.id, name: p.name, price: p.price, stock_quantity: p.stock_quantity, available: p.stock_quantity > 0,
  }))));
});

app.get(`${BASE}/ai/products/:id/availability`, (req, res) => {
  const product = products.find(p => p.id === parseInt(req.params.id));
  if (!product) return res.status(404).json(err('Product not found', 'PRODUCT_NOT_FOUND'));
  res.json(ok({
    product_id: product.id, name: product.name, available_stock: product.stock_quantity,
    minimum_stock: product.min_stock,
    availability: product.stock_quantity === 0 ? 'out_of_stock' : product.stock_quantity <= product.min_stock ? 'low_stock' : 'in_stock',
  }));
});

app.post(`${BASE}/ai/orders`, (req, res) => {
  const { customer_id, items, notes } = req.body;
  // Reuse order creation logic
  const customer = customers.find(c => c.id === customer_id);
  if (!customer) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  const orderItems = (items || []).map(item => {
    const product = products.find(p => p.id === item.product_id);
    return { product_id: item.product_id, quantity: item.quantity, unit_price: product?.price || 0, subtotal: item.quantity * (product?.price || 0) };
  });
  const subtotal = orderItems.reduce((s, i) => s + i.subtotal, 0);
  const order = {
    id: Math.max(...orders.map(o => o.id), 1000) + 1,
    order_number: 'ORD-' + (Math.max(...orders.map(o => o.id), 1000) + 1),
    customer_id, subtotal, discount: 0, total: subtotal, status: 'pending', items: orderItems, notes: notes || '', created_at: now(),
  };
  orders.push(order);
  res.status(201).json(ok(order, 'Order created via AI'));
});
app.get(`${BASE}/ai/orders/:id`, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  if (!order) return res.status(404).json(err('Order not found', 'ORDER_NOT_FOUND'));
  res.json(ok(order));
});

app.post(`${BASE}/ai/appointments/availability`, (req, res) => {
  const { date, employee_id, duration } = req.body;
  if (!date) return res.status(400).json(err('date is required', 'VALIDATION_ERROR'));
  res.json(ok({ date, available_slots: generateSlots(date, duration || 30) }));
});
app.post(`${BASE}/ai/appointments`, (req, res) => {
  const { customer_id, employee_id, title, start_time, end_time, notes } = req.body;
  const apt = {
    id: Math.max(...appointments.map(a => a.id), 200) + 1,
    customer_id, employee_id, title: title || 'Appointment',
    start_time, end_time, status: 'scheduled', notes: notes || '', created_at: now(),
  };
  appointments.push(apt);
  res.status(201).json(ok(apt, 'Appointment booked via AI'));
});
app.get(`${BASE}/ai/appointments/:id`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  res.json(ok(apt));
});
app.post(`${BASE}/ai/appointments/:id/cancel`, (req, res) => {
  const apt = appointments.find(a => a.id === parseInt(req.params.id));
  if (!apt) return res.status(404).json(err('Appointment not found', 'APPOINTMENT_NOT_FOUND'));
  apt.status = 'cancelled';
  res.json(ok(apt, 'Appointment cancelled via AI'));
});

app.get(`${BASE}/ai/customers/lookup`, (req, res) => {
  const { email, phone } = req.query;
  const customer = customers.find(c => (email && c.email === email) || (phone && c.phone === phone));
  if (!customer) return res.status(404).json(err('Customer not found', 'CUSTOMER_NOT_FOUND'));
  res.json(ok(customer));
});
app.post(`${BASE}/ai/customers`, (req, res) => {
  const customer = { id: Math.max(...customers.map(c => c.id), 0) + 1, ...req.body, active: true, created_at: now() };
  customers.push(customer);
  res.status(201).json(ok(customer, 'Customer created via AI'));
});
app.get(`${BASE}/ai/business-info`, (req, res) => {
  res.json(ok({
    name: 'SIBMS Business',
    address: 'Karachi, Pakistan',
    phone: '+923001234567',
    email: 'info@sibms.com',
    working_hours: 'Mon-Sat 09:00-18:00',
  }));
});
app.get(`${BASE}/ai/services`, (req, res) => {
  res.json(ok([
    { id: 1, name: 'Business Consultation', duration: 30, price: 0 },
    { id: 2, name: 'Product Demo', duration: 45, price: 0 },
    { id: 3, name: 'Technical Support', duration: 60, price: 0 },
  ]));
});

// ============ MCP ENDPOINT (mock) ============
app.post('/mcp', (req, res) => {
  const { tool, params } = req.body;
  let result = {};
  switch (tool) {
    case 'search_products': {
      const q = (params?.query || '').toLowerCase();
      result = products.filter(p => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
      break;
    }
    case 'get_product':
      result = products.find(p => p.id === params?.product_id) || null;
      break;
    case 'check_inventory': {
      const p = params?.product_id
        ? products.find(p => p.id === params.product_id)
        : products.find(p => p.sku === params?.sku);
      result = p ? { product_id: p.id, product_name: p.name, available_stock: p.stock_quantity, minimum_stock: p.min_stock, availability: p.stock_quantity === 0 ? 'out_of_stock' : p.stock_quantity <= p.min_stock ? 'low_stock' : 'in_stock' } : null;
      break;
    }
    case 'add_stock': {
      const p = products.find(p => p.id === params?.product_id);
      if (p) { p.stock_quantity += params.quantity || 0; result = { product_id: p.id, new_stock: p.stock_quantity }; }
      break;
    }
    case 'create_order':
    case 'get_order':
    case 'search_customers':
    case 'create_customer':
    case 'check_appointment_availability':
    case 'book_appointment':
    case 'reschedule_appointment':
    case 'cancel_appointment':
    case 'get_business_summary':
      result = { tool, params, note: 'Mock MCP tool response' };
      break;
    default:
      return res.status(400).json(err('Unknown MCP tool: ' + tool, 'UNKNOWN_TOOL'));
  }
  res.json({ success: true, tool, result });
});

// ============ 404 CATCH-ALL ============
app.use((req, res) => {
  res.status(404).json(err(`Route not found: ${req.method} ${req.path}`, 'ROUTE_NOT_FOUND'));
});

app.listen(PORT, () => {
  console.log(`SIBMS mock API running at http://localhost:${PORT}${BASE}`);
  console.log(`MCP endpoint: http://localhost:${PORT}/mcp`);
  console.log(`\nDemo login: admin@example.com / password123`);
});
