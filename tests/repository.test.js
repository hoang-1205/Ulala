import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeRow, revision, locked } from '../src/API/repository.js';
const valid = ['#0000001', 'Tài Khoản Blox Fruits #0000001', 80000, 100000, 'active', 1, 'image-id', 'ảnh.png', '2026-12-06', '2026-12-06', 1];
test('direct Sheets price and state edits change revision', () => {
  const before = decodeRow(valid, 'account', 1);
  const row = [...valid]; row[2] = 75000; row[4] = 'hidden';
  const after = decodeRow(row, 'account', 1);
  assert.equal(after.price, 75000); assert.equal(after.status, 'hidden'); assert.notEqual(before.revision, after.revision);
});
test('invalid Sheets data fails closed instead of leaking or corrupting state', () => {
  for (const [column, value] of [[0, '#1'], [2, '80.000đ'], [2, ''], [4, 'bad-state'], [5, -1], [5, ''], [3, 70000]]) {
    const row = [...valid]; row[column] = value; assert.throws(() => decodeRow(row, 'account', 1));
  }
  assert.equal(decodeRow([], 'account', 2), null);
  assert.equal(revision(valid), revision([...valid]));
});
test('write lock serializes mutations and continues after a failed write', async () => {
  const actions = [];
  const one = locked(async () => { actions.push('start'); await new Promise(resolve => setTimeout(resolve, 10)); actions.push('end'); throw new Error('temporary'); });
  const two = locked(async () => { actions.push('next'); });
  await Promise.allSettled([one, two]); assert.deepEqual(actions, ['start', 'end', 'next']);
});
