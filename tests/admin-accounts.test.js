import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchAdmin } from '../src/API/admin-accounts.js';

test('TKWEB compares the exact displayed password, preserving leading zeroes', () => {
  const rows = [['Tên TK', 'Mật khẩu'], ['shop-owner', '0012345678']];
  assert.equal(matchAdmin(rows, 'shop-owner', '0012345678'), true);
  assert.equal(matchAdmin(rows, 'shop-owner', '12345678'), false);
  assert.equal(matchAdmin(rows, 'shop-owner', '0012345678 '), false);
  assert.equal(matchAdmin(rows, 'someone-else', '0012345678'), false);
});

test('blank passwords, empty sheets, malformed headers and ambiguous users fail closed', () => {
  assert.equal(matchAdmin([['Tên TK', 'Mật khẩu'], ['admin', '']], 'admin', ''), false);
  assert.equal(matchAdmin([['Tên TK', 'Mật khẩu']], 'admin', 'guess'), false);
  assert.throws(() => matchAdmin([], 'admin', 'guess'), { code: 'ADMIN_SHEET_INVALID' });
  assert.throws(() => matchAdmin([['Name', 'Password']], 'admin', 'guess'), { code: 'ADMIN_SHEET_INVALID' });
  assert.throws(() => matchAdmin([['Tên TK', 'Mật khẩu'], ['admin', 'one'], ['admin', 'two']], 'admin', 'one'), { code: 'ADMIN_SHEET_INVALID' });
});
import { verifySheetAdmin } from '../src/API/admin-accounts.js';

test('five wrong passwords lock TKWEB until manually unlocked; correct login resets failures', async () => {
  const rows = [['Tên TK', 'Mật khẩu'], ['admin', 'correct-password']];
  const sheets = { spreadsheets: { values: { batchUpdate: async ({ requestBody }) => {
    for (const entry of requestBody.data) {
      const row = Number(entry.range.match(/!C(\d+)/)[1]) - 1;
      rows[row][2] = entry.values[0][0]; rows[row][3] = entry.values[0][1];
    }
  } } } };
  for (let i = 1; i < 5; i++) {
    await assert.rejects(verifySheetAdmin(sheets, rows, 'admin', 'wrong'), { status: 401 });
    assert.equal(rows[1][3], i);
  }
  await assert.rejects(verifySheetAdmin(sheets, rows, 'admin', 'wrong'), { code: 'ACCOUNT_LOCKED' });
  assert.equal(rows[1][2], 'Đã khóa');
  await assert.rejects(verifySheetAdmin(sheets, rows, 'admin', 'correct-password'), { code: 'ACCOUNT_LOCKED' });
  rows[1][2] = 'Hoạt động';
  await assert.rejects(verifySheetAdmin(sheets, rows, 'admin', 'wrong'), { status: 401 });
  assert.equal(rows[1][3], 1);
  await verifySheetAdmin(sheets, rows, 'admin', 'correct-password');
  assert.equal(rows[1][3], 0);
});

test('unknown users and incompatible columns never modify TKWEB; write failure denies login', async () => {
  let writes = 0;
  const sheets = { spreadsheets: { values: { batchUpdate: async () => { writes++; throw new Error('offline'); } } } };
  await assert.rejects(verifySheetAdmin(sheets, [['Tên TK', 'Mật khẩu'], ['admin', 'correct']], 'unknown', 'wrong'), { status: 401 });
  await assert.rejects(verifySheetAdmin(sheets, [['Tên TK', 'Mật khẩu', 'Other'], ['admin', 'correct']], 'admin', 'correct'), { code: 'ADMIN_SHEET_INVALID' });
  assert.equal(writes, 0);
  await assert.rejects(verifySheetAdmin(sheets, [['Tên TK', 'Mật khẩu'], ['admin', 'correct']], 'admin', 'correct'), { code: 'ADMIN_SHEET_WRITE_FAILED' });
});
