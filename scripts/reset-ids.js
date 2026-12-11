import { createConnection } from 'node:net';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { googleApis, spreadsheetId } from '../src/API/google.js';
import { allProducts, metadata } from '../src/API/repository.js';
import { displayId } from '../src/API/domain.js';
import { runtimeDir } from '../src/API/runtime.js';

// Run only with the shop stopped: Google Sheets has no cross-process write lock.
const listening = await new Promise(resolve => {
  const socket = createConnection({ host: process.env.HOST || '127.0.0.1', port: Number(process.env.PORT || 3000) });
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', error => { if (error.code === 'ECONNREFUSED') resolve(false); else resolve(true); });
  socket.setTimeout(2000, () => { socket.destroy(); resolve(true); });
});
if (listening) throw new Error('Dừng website trước khi chạy reset:ids.');
const { sheets } = await googleApis();
const products = await allProducts();
const meta = await metadata();
const ranges = ["'Tài khoản'!A:K", "'Item'!A:K", "'_System'!A:B"];
const snapshot = (await sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges, valueRenderOption: 'UNFORMATTED_VALUE' })).data;
const requests = [], mapping = [];
const cell = value => ({ userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: value } });
for (const kind of ['account', 'item']) {
  const list = products.filter(p => p.kind === kind).sort((a, b) => a.sequence - b.sequence);
  const sheetId = meta.find(s => s.title === (kind === 'account' ? 'Tài khoản' : 'Item'))?.sheetId;
  const systemId = meta.find(s => s.title === '_System')?.sheetId;
  if (sheetId === undefined || systemId === undefined) throw new Error('Thiếu tab sản phẩm hoặc _System.');
  list.forEach((p, index) => {
    const sequence = index + 1, id = displayId(kind, sequence);
    mapping.push({ kind, oldId: p.id, newId: id });
    const name = kind === 'account' && p.name.endsWith(p.id) ? p.name.slice(0, -p.id.length) + id : p.name;
    requests.push({ updateCells: { start: { sheetId, rowIndex: p.rowIndex, columnIndex: 0 }, rows: [{ values: [cell(id), cell(name)] }], fields: 'userEnteredValue' } });
    requests.push({ updateCells: { start: { sheetId, rowIndex: p.rowIndex, columnIndex: 10 }, rows: [{ values: [cell(sequence)] }], fields: 'userEnteredValue' } });
  });
  requests.push({ updateCells: { start: { sheetId: systemId, rowIndex: kind === 'account' ? 1 : 2, columnIndex: 0 }, rows: [{ values: [cell(kind), cell(list.length)] }], fields: 'userEnteredValue' } });
}
const directory = resolve(runtimeDir, 'backups');
await mkdir(directory, { recursive: true });
const backup = resolve(directory, `reset-ids-${Date.now()}.json`);
await writeFile(backup, JSON.stringify({ spreadsheetId, snapshot, mapping }, null, 2), { mode: 0o600, flag: 'wx' });
const current = (await sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges, valueRenderOption: 'UNFORMATTED_VALUE' })).data;
if (JSON.stringify(snapshot.valueRanges) !== JSON.stringify(current.valueRanges)) throw new Error('Dữ liệu đã thay đổi trong lúc chuẩn bị. Chưa cập nhật ID.');
await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }, { retry: false, timeout: 30000 });
const updated = await allProducts();
for (const entry of mapping) {
  const old = products.find(p => p.kind === entry.kind && p.id === entry.oldId);
  const actual = updated.find(p => p.kind === entry.kind && p.id === entry.newId);
  if (!actual || actual.imageId !== old.imageId || actual.price !== old.price || actual.stock !== old.stock || actual.status !== old.status) throw new Error('Cần kiểm tra lại kết quả với bản sao lưu.');
}
console.log(JSON.stringify({ ok: true, accounts: updated.filter(p => p.kind === 'account').length, items: updated.filter(p => p.kind === 'item').length, backup }));
