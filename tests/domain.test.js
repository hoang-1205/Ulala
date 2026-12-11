import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayId, prices, stockAfterSale, selectProducts } from '../src/API/domain.js';
test('independent ID widths and exhaustion', () => {
  assert.equal(displayId('account', 1), '#0000001');
  assert.equal(displayId('item', 1), '#00001');
  assert.equal(displayId('account', 9999999), '#9999999');
  assert.throws(() => displayId('item', 100000));
  assert.throws(() => displayId('account', 0));
});
test('card price rounds per item before multiplying quantity', () => {
  assert.deepEqual(prices(100000, 3), { atm: 300000, card: 360000 });
  assert.deepEqual(prices(3, 3), { atm: 9, card: 12 });
  assert.throws(() => prices(-1)); assert.throws(() => prices(100, 0));
  assert.throws(() => prices(1e12, 10000), { status: 400 });
});
test('stock changes only by valid admin sale', () => {
  assert.equal(stockAfterSale(10, 3), 7); assert.equal(stockAfterSale(3, 3), 0);
  for (const sold of [-1, 0, 11, 1.5, NaN]) assert.throws(() => stockAfterSale(10, sold));
});
const product = (n, extra = {}) => ({ kind: 'account', id: displayId('account', n), sequence: n, name: `Tài Khoản Blox Fruits ${displayId('account', n)}`, price: n * 10000, status: 'active', stock: 1, revision: 'r', imageId: 'private-drive-id', filename: 'private.png', ...extra });
test('public listing excludes hidden/sold but keeps sold out items', () => {
  const result = selectProducts([product(1), product(2, { status: 'hidden' }), product(3, { status: 'sold' })], {});
  assert.equal(result.total, 1); assert.equal(result.products[0].imageId, undefined); assert.equal(result.products[0].filename, undefined);
  const item = product(1, { kind: 'item', id: '#00001', stock: 0 });
  assert.equal(selectProducts([item], { kind: 'item' }).total, 1);
});
test('filter uses ATM, supports search, newest first and pages of 24', () => {
  const rows = Array.from({ length: 30 }, (_, i) => product(i + 1));
  const first = selectProducts(rows, {}); assert.equal(first.products.length, 24); assert.equal(first.products[0].sequence, undefined); assert.equal(first.products[0].id, '#0000030');
  assert.equal(selectProducts(rows, { page: 2 }).products.length, 6);
  assert.equal(selectProducts(rows, { q: '#0000003', min: 30000, max: 30000 }).total, 1);
  assert.equal(selectProducts(rows, { q: '#0000003', min: 36000 }).total, 0);
  assert.throws(() => selectProducts(rows, { min: 10, max: 1 }));
});
