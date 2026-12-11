import { createHash } from 'node:crypto';
import { googleApis, spreadsheetId } from './google.js';
import { AppError, displayId } from './domain.js';
export const headers = ['ID', 'Tên', 'Giá ATM', 'Giá gốc', 'Trạng thái', 'Số lượng', 'Drive File ID', 'Tên tệp ảnh', 'Ngày tạo', 'Ngày sửa', 'Thứ tự'];
const tabs = { account: 'Tài khoản', item: 'Item' };
const quote = title => `'${title.replaceAll("'", "''")}'`;
export const defaults = { shopName: 'Hoàng Shop', phone: '0378755660', zalo: 'https://zalo.me/0378755660' };
let chain = Promise.resolve();
let imageSnapshot = null;
let imageSnapshotAt = 0;
export async function productsForImages() {
  if (imageSnapshot && Date.now() - imageSnapshotAt < 3000) return imageSnapshot;
  return allProducts();
}
export function locked(fn) { const job = chain.then(fn); chain = job.catch(() => {}); return job; }
const cells = row => row.map(v => ({ userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: String(v ?? '') } }));
export function revision(row) { return createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0, 20); }
export function decodeRow(row, kind, rowIndex) {
  const [id, name, price, original, status, stock, imageId, filename, createdAt, updatedAt, sequence] = row;
  if (!id) return null;
  const parsed = { kind, id, name, price: Number(price), originalPrice: original === '' || original === undefined ? null : Number(original), status, stock: Number(stock), imageId, filename, createdAt, updatedAt, sequence: Number(sequence), rowIndex, revision: revision(row) };
  if (price === '' || price === undefined || stock === '' || stock === undefined || !['active', 'hidden', 'sold'].includes(status) || (kind === 'item' && status === 'sold') || !Number.isSafeInteger(parsed.price) || parsed.price < 0 || parsed.price > 1e12 || !Number.isSafeInteger(parsed.stock) || parsed.stock < 0 || parsed.stock > 1e6 || !Number.isSafeInteger(parsed.sequence) || displayId(kind, parsed.sequence) !== id || !name || !imageId || (parsed.originalPrice !== null && (!Number.isSafeInteger(parsed.originalPrice) || parsed.originalPrice <= parsed.price || parsed.originalPrice > 1e12))) throw new AppError(503, `Dữ liệu không hợp lệ tại ${tabs[kind]}, dòng ${rowIndex + 1}. Admin cần kiểm tra Sheets.`, 'INVALID_SHEET_DATA');
  return parsed;
}
function encode(p) { return [p.id, p.name, p.price, p.originalPrice ?? '', p.status, p.stock, p.imageId, p.filename, p.createdAt, p.updatedAt, p.sequence]; }
export async function metadata() {
  const { sheets } = await googleApis();
  const result = await sheets.spreadsheets.get({ spreadsheetId, fields: 'sheets(properties)' });
  return result.data.sheets.map(s => s.properties);
}
export async function initialize() {
  const { sheets } = await googleApis();
  const meta = await metadata();
  const definitions = { 'Tài khoản': headers, Item: headers, _System: ['Loại', 'ID cuối'], _Settings: ['Khóa', 'Giá trị'] };
  const requests = [];
  let next = Math.max(0, ...meta.map(s => s.sheetId)) + 1;
  for (const [title, head] of Object.entries(definitions)) {
    let sheet = meta.find(s => s.title === title);
    if (sheet) {
      const values = (await sheets.spreadsheets.values.get({ spreadsheetId, range: `${quote(title)}!A:K` })).data.values || [];
      if (JSON.stringify(values[0]) === JSON.stringify(head)) continue;
      if (values.slice(1).some(r => r.some(v => v !== ''))) throw new AppError(409, `Tab ${title} có dữ liệu theo cấu trúc khác. Cần chuyển đổi trước, hệ thống không ghi đè.`);
    } else {
      sheet = { sheetId: next++, title };
      requests.push({ addSheet: { properties: { ...sheet, gridProperties: { rowCount: 1000, columnCount: 11, frozenRowCount: 1 } } } });
    }
    const rows = [head];
    if (title === '_System') rows.push(['account', 0], ['item', 0]);
    if (title === '_Settings') rows.push(...Object.entries(defaults));
    requests.push({ updateCells: { start: { sheetId: sheet.sheetId, rowIndex: 0, columnIndex: 0 }, rows: rows.map(r => ({ values: cells(r) })), fields: 'userEnteredValue' } });
    requests.push({ repeatCell: { range: { sheetId: sheet.sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: .88, green: .84, blue: 1 } } }, fields: 'userEnteredFormat' } });
  }
  if (requests.length) await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }, { retry: false, timeout: 30000 });
  return { ok: true };
}
export async function allProducts() {
  const { sheets } = await googleApis();
  const response = await sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges: Object.values(tabs).map(t => `${quote(t)}!A:K`), valueRenderOption: 'UNFORMATTED_VALUE' });
  const products = [];
  for (const [index, kind] of ['account', 'item'].entries()) {
    const rows = response.data.valueRanges[index].values || [];
    if (JSON.stringify(rows[0]) !== JSON.stringify(headers)) throw new AppError(503, 'Admin cần khởi tạo cấu trúc Google Sheets.', 'SHEETS_NOT_INITIALIZED');
    for (let i = 1; i < rows.length; i++) { const p = decodeRow(rows[i], kind, i); if (p) products.push(p); }
  }
  if (new Set(products.map(p => p.id)).size !== products.length) throw new AppError(503, 'Sheets có ID sản phẩm trùng nhau.');
  imageSnapshot = products; imageSnapshotAt = Date.now();
  return products;
}
export async function settings() {
  const { sheets } = await googleApis();
  const values = (await sheets.spreadsheets.values.get({ spreadsheetId, range: "'_Settings'!A2:B4" })).data.values || [];
  return { ...defaults, ...Object.fromEntries(values) };
}
export async function saveSettings(value) {
  const { sheets } = await googleApis();
  await sheets.spreadsheets.values.update({ spreadsheetId, range: "'_Settings'!A2:B4", valueInputOption: 'RAW', requestBody: { values: Object.entries(value) } }, { retry: false });
}
export async function nextSequence(kind, products) {
  const { sheets } = await googleApis();
  const row = kind === 'account' ? 2 : 3;
  const values = (await sheets.spreadsheets.values.get({ spreadsheetId, range: `'_System'!A${row}:B${row}` })).data.values?.[0];
  if (!values || values[0] !== kind || !/^\d+$/.test(String(values[1]))) throw new AppError(503, 'Bộ đếm ID bị thiếu hoặc sai. Không được xóa tab _System.');
  const max = products.filter(p => p.kind === kind).reduce((n, p) => Math.max(n, p.sequence), 0);
  const sequence = Math.max(Number(values[1]), max) + 1; displayId(kind, sequence); return sequence;
}
export async function saveProduct(p, existing) {
  const { sheets } = await googleApis();
  const meta = await metadata(); const sheet = meta.find(s => s.title === tabs[p.kind]);
  const requests = [];
  if (existing) requests.push({ updateCells: { start: { sheetId: sheet.sheetId, rowIndex: existing.rowIndex, columnIndex: 0 }, rows: [{ values: cells(encode(p)) }], fields: 'userEnteredValue' } });
  else {
    requests.push({ appendCells: { sheetId: sheet.sheetId, rows: [{ values: cells(encode(p)) }], fields: 'userEnteredValue' } });
    requests.push({ updateCells: { start: { sheetId: meta.find(s => s.title === '_System').sheetId, rowIndex: p.kind === 'account' ? 1 : 2, columnIndex: 1 }, rows: [{ values: cells([p.sequence]) }], fields: 'userEnteredValue' } });
  }
  await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } }, { retry: false, timeout: 30000 });
  imageSnapshot = null;
  return p;
}
export async function removeProduct(p) {
  const { sheets } = await googleApis();
  const meta = await metadata();
  await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ deleteDimension: { range: { sheetId: meta.find(s => s.title === tabs[p.kind]).sheetId, dimension: 'ROWS', startIndex: p.rowIndex, endIndex: p.rowIndex + 1 } } }] } }, { retry: false, timeout: 30000 });
  imageSnapshot = null;
}
