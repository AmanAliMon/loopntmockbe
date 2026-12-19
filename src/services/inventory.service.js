const db = require('../db');
const { HttpError } = require('../utils/response');

/**
 * Adjust stock atomically and record a transaction.
 * delta can be positive (stock-in) or negative (stock-out).
 */
function changeStock({ productId, delta, type, reason = '', reference = '' }) {
  const tx = db.transaction(() => {
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');

    const previous = product.stock_quantity;
    const next = previous + delta;
    if (next < 0) {
      throw new HttpError(400, 'Insufficient stock', 'INSUFFICIENT_STOCK');
    }

    db.prepare('UPDATE products SET stock_quantity = ? WHERE id = ?').run(next, productId);
    const info = db
      .prepare(
        `INSERT INTO inventory_transactions
         (product_id, transaction_type, quantity, previous_stock, new_stock, reason, reference)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(productId, type, Math.abs(delta), previous, next, reason, reference);

    return {
      transaction_id: info.lastInsertRowid,
      product_id: productId,
      transaction_type: type,
      quantity: Math.abs(delta),
      previous_stock: previous,
      new_stock: next,
    };
  });
  return tx();
}

exports.stockIn = (productId, quantity, reason, reference) =>
  changeStock({ productId, delta: quantity, type: 'stock_in', reason, reference });

exports.stockOut = (productId, quantity, reason, reference) =>
  changeStock({ productId, delta: -quantity, type: 'stock_out', reason, reference });

exports.adjust = (productId, newQuantity, reason) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) throw new HttpError(404, 'Product not found', 'PRODUCT_NOT_FOUND');
  if (newQuantity < 0) throw new HttpError(400, 'Stock cannot be negative', 'VALIDATION_ERROR');
  const delta = newQuantity - product.stock_quantity;
  return changeStock({ productId, delta, type: 'adjustment', reason: reason || 'Manual adjustment' });
};

exports.getStockStatus = (product) => {
  if (product.stock_quantity === 0) return 'out_of_stock';
  if (product.stock_quantity <= product.min_stock) return 'low_stock';
  return 'in_stock';
};