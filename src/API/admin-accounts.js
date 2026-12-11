import { createHash, timingSafeEqual } from 'node:crypto';
import { adminSpreadsheetId, googleApis, needsReconnect } from './google.js';
import { AppError } from './domain.js';

const adminTab = process.env.GOOGLE_ADMIN_SHEET || 'ADMIN';

export function matchAdmin(rows, username, password) {
  const header = rows[0] || [];
  if (header[0]?.trim() !== 'Tên TK' || header[1]?.trim() !== 'Mật khẩu') {
    throw new AppError(503, 'Tab ADMIN trong bảng Tài khoản đăng nhập cần cột A: Tên TK, cột B: Mật khẩu.', 'ADMIN_SHEET_INVALID');
  }
  const candidates = rows.slice(1).filter(row => String(row[0] ?? '').trim() === username);
  if (candidates.length > 1) throw new AppError(503, 'bảng Tài khoản đăng nhập có tên đăng nhập admin trùng nhau. Hãy kiểm tra tab ADMIN.', 'ADMIN_SHEET_INVALID');
  const stored = candidates[0]?.[1];
  // Compare fixed-length digests. Never return, log or persist the Sheet password.
  const digest = value => createHash('sha256').update(value).digest();
  const matches = timingSafeEqual(digest(password), digest(typeof stored === 'string' ? stored : ''));
  return Boolean(candidates.length === 1 && typeof stored === 'string' && stored.length && password.length && matches);
}

async function authenticate(username, password) {
  let rows, sheets;
  try {
    ({ sheets } = await googleApis());
    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: adminSpreadsheetId,
      range: `'${adminTab.replaceAll("'", "''")}'!A:D`,
      // Preserve leading zeroes in the exact displayed password, as in the supplied Sheet.
      valueRenderOption: 'FORMATTED_VALUE'
    });
    rows = result.data.values || [];
  } catch (error) {
    if (needsReconnect(error) || ['GOOGLE_NOT_CONNECTED', 'GOOGLE_NOT_CONFIGURED', 'GOOGLE_CLIENT_CHANGED'].includes(error.code)) {
      throw new AppError(503, 'Chưa có quyền đọc bảng Tài khoản đăng nhập. Trên máy chủ, dừng npm start rồi chạy npm run connect:google để cấp quyền, sau đó chạy lại npm start.', 'ADMIN_GOOGLE_REQUIRED');
    }
    throw new AppError(503, 'Không đọc được tab ADMIN của bảng Tài khoản đăng nhập. Kiểm tra mạng và quyền truy cập của tài khoản Google đã kết nối.', 'ADMIN_SHEET_UNAVAILABLE');
  }
  return verifySheetAdmin(sheets, rows, username, password);
}

let loginQueue = Promise.resolve();
export function authenticateAdmin(username, password) {
  const attempt = loginQueue.then(() => authenticate(username, password));
  loginQueue = attempt.catch(() => {});
  return attempt;
}

export async function verifySheetAdmin(sheets, rows, username, password) {
  const matches = matchAdmin(rows, username, password);
  const rowIndex = rows.findIndex((row, i) => i > 0 && String(row[0] ?? '').trim() === username);
  if (rowIndex < 0) throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng.');
  const header = rows[0];
  if ((header[2] && header[2].trim() !== 'Trạng thái') || (header[3] && header[3].trim() !== 'Số lần sai')) {
    throw new AppError(503, 'bảng Tài khoản đăng nhập ADMIN cần cột C: Trạng thái, cột D: Số lần sai. Hãy kiểm tra để tránh ghi đè dữ liệu.', 'ADMIN_SHEET_INVALID');
  }
  if ((!header[2] && rows.slice(1).some(row => row[2])) || (!header[3] && rows.slice(1).some(row => row[3]))) {
    throw new AppError(503, 'Cột C hoặc D của ADMIN đã có dữ liệu nhưng chưa có tiêu đề phù hợp.', 'ADMIN_SHEET_INVALID');
  }
  const status = String(rows[rowIndex][2] || '').trim();
  const locked = () => new AppError(403, 'Tài khoản đã bị khóa. Mở bảng Tài khoản đăng nhập, tab ADMIN, đổi Trạng thái thành Hoạt động để mở lại.', 'ACCOUNT_LOCKED');
  if (status === 'Đã khóa') throw locked();
  if (status && status !== 'Hoạt động') throw new AppError(403, 'Trạng thái tài khoản không hợp lệ. Kiểm tra cột Trạng thái trong bảng Tài khoản đăng nhập.', 'ACCOUNT_DISABLED');
  let failures = Number(rows[rowIndex][3] || 0);
  if (!Number.isSafeInteger(failures) || failures < 0) throw new AppError(503, 'Số lần sai trong bảng Tài khoản đăng nhập phải là số nguyên không âm.', 'ADMIN_SHEET_INVALID');
  // Changing the locked status in bảng Tài khoản đăng nhập explicitly unlocks and starts a new count.
  if (failures >= 5) failures = 0;
  failures = matches ? 0 : failures + 1;
  const tab = `'${adminTab.replaceAll("'", "''")}'`;
  const data = [{ range: `${tab}!C${rowIndex + 1}:D${rowIndex + 1}`, values: [[failures >= 5 ? 'Đã khóa' : 'Hoạt động', failures]] }];
  if (!header[2] || !header[3]) data.unshift({ range: `${tab}!C1:D1`, values: [['Trạng thái', 'Số lần sai']] });
  try {
    await sheets.spreadsheets.values.batchUpdate({ spreadsheetId: adminSpreadsheetId, requestBody: { valueInputOption: 'RAW', data } });
  } catch {
    throw new AppError(503, 'Không lưu được trạng thái đăng nhập vào bảng Tài khoản đăng nhập. Kiểm tra quyền chỉnh sửa bảng và thử lại.', 'ADMIN_SHEET_WRITE_FAILED');
  }
  if (failures >= 5) throw locked();
  if (!matches) throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng.');
  return { username };
}
