const db = require('../db');
const { HttpError } = require('../utils/response');
const inventory = require('./inventory.service');

function createOrder({ customerId, items, notes = '' }) {
  const tx = db.transaction(() => {
    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND active = 1').get(customerId);
    if (!customer) throw new HttpError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
    if (!items || items.length === 0) {
      throw new HttpError(400, 'At least one item is required', 'VALIDATION_ERROR');
    }

    // Validate products + stock first, and snapshot prices
    const prepared = items.map((item) => {
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id);
      if (!product) {
        throw new HttpError(404, `Product ${item.product_id} not found`, 'PRODUCT_NOT_FOUND');
      }
      if (product.stock_quantity < item.quantity) {
        throw new HttpError(400, `Insufficient stock for ${product.name}`, 'INSUFFICIENT_STOCK');
      }
      return {
        product_id: product.id,
        quantity: item.quantity,
        unit_price: product.price, // price snapshot
        subtotal: item.quantity * product.price,
      };
    });

    const subtotal = prepared.reduce((s, i) => s + i.subtotal, 0);
    const total = subtotal;

    const orderInsert = db
      .prepare(
        `INSERT INTO orders (order_number, customer_id, subtotal, discount, total, status, notes)
         VALUES (?, ?, ?, 0, ?, 'pending', ?)`
      )
      .run(`TMP-${Date.now()}`, customerId, subtotal, total, notes);
    const orderId = orderInsert.lastInsertRowid;
    const orderNumber = `ORD-${1000 + orderId}`;
    db.prepare('UPDATE orders SET order_number = ? WHERE id = ?').run(orderNumber, orderId);

    const insertItem = db.prepare(
      `INSERT INTO order_items (order_id, product_id, quantity, unit_price, subtotal)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const i of prepared) {
      insertItem.run(orderId, i.product_id, i.quantity, i.unit_price, i.subtotal);
    }

    // Reserve/deduct stock for the order
    for (const i of prepared) {
      inventory.stockOut(i.product_id, i.quantity, `Order ${orderNumber}`, orderNumber);
    }
    db.prepare('UPDATE orders SET stock_deducted = 1 WHERE id = ?').run(orderId);

    return getOrderById(orderId);
  });
  return tx();
}

function getOrderById(id) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
  if (!order) throw new HttpError(404, 'Order not found', 'ORDER_NOT_FOUND');
  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
  order.stock_deducted = !!order.stock_deducted;
  return order;
}

function updateStatus(id, status) {
  const tx = db.transaction(() => {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) throw new HttpError(404, 'Order not found', 'ORDER_NOT_FOUND');

    // Cancelling reverses stock if it was deducted
    if (status === 'cancelled' && order.stock_deducted && order.status !== 'cancelled') {
      const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
      for (const i of items) {
        inventory.stockIn(i.product_id, i.quantity, `Order ${order.order_number} cancelled`, order.order_number);
      }
      db.prepare('UPDATE orders SET stock_deducted = 0 WHERE id = ?').run(id);
    }
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
    return getOrderById(id);
  });
  return tx();
}

module.exports = { createOrder, getOrderById, updateStatus };