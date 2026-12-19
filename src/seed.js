const bcrypt = require('bcryptjs');
const db = require('./db');

function seed() {
  // Roles
  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (id, name, description) VALUES (?, ?, ?)');
  insertRole.run(1, 'admin', 'Full access');
  insertRole.run(2, 'staff', 'Limited access');
  insertRole.run(3, 'ai_agent', 'AI receptionist access');

  // Admin user
  const adminExists = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@example.com');
  if (!adminExists) {
    db.prepare('INSERT INTO users (name, email, password_hash, role_id) VALUES (?, ?, ?, 1)')
      .run('Admin', 'admin@example.com', bcrypt.hashSync('password123', 10));
    console.log('Created admin@example.com / password123');
  }

  // Categories
  if (db.prepare('SELECT COUNT(*) c FROM categories').get().c === 0) {
    db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run('Accessories', 'Computer accessories');
    db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run('Electronics', 'Electronic products');
    db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run('Office Supplies', 'Office items');
  }

  // Products
  if (db.prepare('SELECT COUNT(*) c FROM products').get().c === 0) {
    const insert = db.prepare(
      `INSERT INTO products (name, sku, description, category_id, price, cost_price, stock_quantity, min_stock, unit)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insert.run('Wireless Mouse', 'WM-001', 'Wireless optical mouse', 2, 1500, 900, 50, 10, 'piece');
    insert.run('USB-C Cable', 'UC-002', 'USB-C charging cable', 2, 500, 200, 120, 20, 'piece');
    insert.run('Keyboard', 'KB-003', 'Mechanical keyboard', 2, 3500, 2000, 5, 10, 'piece');
    insert.run('Monitor Stand', 'MS-004', 'Adjustable monitor stand', 1, 2500, 1200, 0, 5, 'piece');
  }

  // Customers
  if (db.prepare('SELECT COUNT(*) c FROM customers').get().c === 0) {
    const insert = db.prepare('INSERT INTO customers (name, email, phone, address) VALUES (?, ?, ?, ?)');
    insert.run('Ahmed Khan', 'ahmed@example.com', '+923001112233', 'Karachi, Pakistan');
    insert.run('Sara Ali', 'sara@example.com', '+923004445566', 'Lahore, Pakistan');
  }

  // Employees
  if (db.prepare('SELECT COUNT(*) c FROM employees').get().c === 0) {
    const insert = db.prepare('INSERT INTO employees (name, email, role) VALUES (?, ?, ?)');
    insert.run('Dr. Smith', 'smith@example.com', 'consultant');
    insert.run('Jane Doe', 'jane@example.com', 'receptionist');
  }

  // Supplier
  if (db.prepare('SELECT COUNT(*) c FROM suppliers').get().c === 0) {
    db.prepare('INSERT INTO suppliers (name, email, phone, address, contact_person) VALUES (?, ?, ?, ?, ?)')
      .run('ABC Electronics', 'sales@abc.com', '+923001234567', 'Karachi, Pakistan', 'Ali');
  }

  console.log('Seed complete.');
}

seed();