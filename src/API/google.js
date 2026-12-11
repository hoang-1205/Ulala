import { google } from 'googleapis';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import sharp from 'sharp';
import { readState, writeState } from './runtime.js';
import { AppError } from './domain.js';
export const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID || '';
export const adminSpreadsheetId = process.env.GOOGLE_ADMIN_SPREADSHEET_ID || '';
const adminTab = process.env.GOOGLE_ADMIN_SHEET || 'ADMIN';
export const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID || '';
export const baseUrl = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');
const scopes = ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/drive'];
const states = new Map();
let client;
let sheetsQueue = Promise.resolve();
let nextSheetRequest = 0;
function paceSheets(fn) {
  return (...args) => {
    const run = sheetsQueue.then(async () => {
      const wait = nextSheetRequest - Date.now();
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      nextSheetRequest = Date.now() + 1100;
      return fn(...args);
    });
    sheetsQueue = run.catch(() => {});
    return run;
  };
}
export function oauthConfigured() { return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET); }
function newClient() {
  if (!oauthConfigured()) throw new AppError(503, 'Cần cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong .env.', 'GOOGLE_NOT_CONFIGURED');
  return new google.auth.OAuth2({ clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, redirectUri: baseUrl + '/api/google/callback', transporterOptions: { timeout: 30000 } });
}
export async function getClient() {
  if (client) return client;
  const auth = newClient();
  const tokens = await readState('google');
  if (!tokens?.refresh_token) throw new AppError(503, 'Chưa cấp quyền Google. Mở mục Dữ liệu Google để kết nối lần đầu.', 'GOOGLE_NOT_CONNECTED');
  if (tokens.clientId !== process.env.GOOGLE_CLIENT_ID) throw new AppError(503, 'OAuth Client đã thay đổi. Chạy npm run connect:google để cấp quyền cho dự án Google hiện tại.', 'GOOGLE_CLIENT_CHANGED');
  auth.setCredentials(tokens); client = auth;
  return client;
}
export function startOAuth(session) {
  const auth = newClient();
  for (const [key, value] of states) if (value.expires < Date.now()) states.delete(key);
  const state = randomBytes(32).toString('hex');
  states.set(state, { expires: Date.now() + 600000, session });
  return auth.generateAuthUrl({ access_type: 'offline', prompt: 'consent', state, scope: scopes });
}
export async function finishOAuth(query) {
  const state = states.get(query.state); states.delete(query.state);
  if (!state || state.expires < Date.now() || state.session.expires < Date.now()) throw new AppError(400, 'Liên kết cấp quyền đã hết hạn. Vui lòng bắt đầu lại.', 'OAUTH_STATE_INVALID');
  if (query.error || typeof query.code !== 'string') throw new AppError(400, 'Bạn chưa cấp quyền kết nối Google.', 'GOOGLE_PERMISSION_DENIED');
  const auth = newClient();
  let tokens;
  try { ({ tokens } = await auth.getToken(query.code)); }
  catch (error) {
    const reason = error.response?.data?.error;
    if (reason === 'invalid_client' || reason === 'unauthorized_client') throw new AppError(503, 'Google từ chối OAuth Client. Kiểm tra Client ID và Client Secret trong .env.', 'GOOGLE_CLIENT_INVALID');
    if (reason === 'invalid_grant') throw new AppError(400, 'Mã cấp quyền Google đã hết hạn hoặc đã được sử dụng. Hãy bắt đầu kết nối lại.', 'GOOGLE_CODE_EXPIRED');
    throw new AppError(503, 'Không đổi được mã cấp quyền thành phiên Google. Kiểm tra kết nối mạng của máy chủ rồi kết nối lại.', 'GOOGLE_TOKEN_EXCHANGE_FAILED');
  }
  if (!tokens.refresh_token) throw new AppError(400, 'Google chưa cấp quyền truy cập ngoại tuyến. Hãy kết nối lại.', 'GOOGLE_OFFLINE_REQUIRED');
  let granted = new Set((tokens.scope || '').split(' '));
  if (!tokens.scope && tokens.access_token) {
    try { granted = new Set((await auth.getTokenInfo(tokens.access_token)).scopes); }
    catch { throw new AppError(503, 'Không kiểm tra được quyền Google đã cấp. Hãy thử kết nối lại.', 'GOOGLE_SCOPE_CHECK_FAILED'); }
  }
  if (!scopes.every(scope => granted.has(scope))) throw new AppError(400, 'Cần cấp cả quyền Google Sheets và Google Drive để quản lý sản phẩm.', 'GOOGLE_SCOPES_REQUIRED');
  try { await writeState('google', { ...tokens, clientId: process.env.GOOGLE_CLIENT_ID, scope: [...granted].join(' ') }); }
  catch { throw new AppError(503, 'Đã được Google cấp quyền nhưng máy chủ không lưu được phiên. Kiểm tra quyền ghi thư mục .runtime rồi kết nối lại.', 'GOOGLE_SAVE_FAILED'); }
  client = null;
}
export function needsReconnect(error) {
  return error.response?.data?.error === 'invalid_grant' || error.response?.status === 401;
}
export async function googleApis() {
  const auth = await getClient();
  const sheets = google.sheets({ version: 'v4', auth, timeout: 30000 });
  for (const [target, methods] of [[sheets.spreadsheets, ['get', 'batchUpdate']], [sheets.spreadsheets.values, ['get', 'batchGet', 'update']]]) {
    for (const method of methods) target[method] = paceSheets(target[method].bind(target));
  }
  return { sheets, drive: google.drive({ version: 'v3', auth, timeout: 30000 }) };
}
export async function connectionStatus() {
  const info = { connected: false, configured: oauthConfigured(), authorized: false, spreadsheetUrl: spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit` : '#', folderUrl: folderId ? `https://drive.google.com/drive/folders/${folderId}` : '#' };
  if (!info.configured) return { ...info, message: 'Chưa cấu hình OAuth Client trong .env.' };
  if (!spreadsheetId || !adminSpreadsheetId) return { ...info, message: 'Cần nhập ID bảng Chi tiết sản phẩm và Tài khoản đăng nhập trong .env.' };
  if (!folderId) return { ...info, message: 'Chưa nhập đường dẫn thư mục Ảnh SP trong .env. Cần GOOGLE_DRIVE_FOLDER_ID trước khi tải ảnh.' };
  const tokens = await readState('google');
  if (!tokens?.refresh_token) return { ...info, message: 'Chưa cấp quyền Google. Kết nối một lần để bắt đầu; máy chủ sẽ tự làm mới phiên truy cập.' };
  if (tokens.clientId !== process.env.GOOGLE_CLIENT_ID) return { ...info, message: 'OAuth Client đã đổi hoặc quyền cũ chưa gắn với Client hiện tại. Dừng website rồi chạy npm run connect:google để cấp quyền mới.' };
  info.authorized = true;
  try {
    const { drive, sheets } = await googleApis();
    let adminSheet, adminFile;
    try {
      [adminSheet, adminFile] = await Promise.all([
        sheets.spreadsheets.values.get({ spreadsheetId: adminSpreadsheetId, range: `'${adminTab.replaceAll("'", "''")}'!A1:D1` }),
        drive.files.get({ fileId: adminSpreadsheetId, supportsAllDrives: true, fields: 'capabilities(canEdit)' })
      ]);
    } catch (error) {
      if (needsReconnect(error)) throw error;
      return { ...info, message: 'Không đọc được bảng Tài khoản đăng nhập hoặc tab ADMIN. Kiểm tra quyền truy cập của Gmail đã cấp cho website.' };
    }
    if (!adminFile.data.capabilities?.canEdit) return { ...info, message: 'Tài khoản Google chưa có quyền sửa bảng Tài khoản đăng nhập. Cần quyền chỉnh sửa để ghi số lần đăng nhập sai.' };
    const head = adminSheet.data.values?.[0] || [];
    if (head[0]?.trim() !== 'Tên TK' || head[1]?.trim() !== 'Mật khẩu' || (head[2] && head[2].trim() !== 'Trạng thái') || (head[3] && head[3].trim() !== 'Số lần sai')) return { ...info, message: 'Tab ADMIN cần các cột Tên TK, Mật khẩu, Trạng thái, Số lần sai đúng thứ tự.' };
    const [folder, sheet, sheetFile] = await Promise.all([
      drive.files.get({ fileId: folderId, supportsAllDrives: true, fields: 'id,name,mimeType,capabilities(canAddChildren)' }),
      sheets.spreadsheets.get({ spreadsheetId, fields: 'spreadsheetId,properties(title)' }),
      drive.files.get({ fileId: spreadsheetId, supportsAllDrives: true, fields: 'capabilities(canEdit)' })
    ]);
    if (!sheetFile.data.capabilities?.canEdit) return { ...info, message: 'Tài khoản Google chưa có quyền chỉnh sửa bảng Chi tiết sản phẩm. Cấp quyền Người chỉnh sửa hoặc kết nối đúng tài khoản.' };
    if (folder.data.mimeType !== 'application/vnd.google-apps.folder' || !folder.data.capabilities?.canAddChildren) return { ...info, message: 'Tài khoản Google chưa có quyền tải ảnh vào Ảnh SP. Kiểm tra quyền của thư mục hoặc kết nối đúng tài khoản.' };
    return { ...info, connected: true, folder: folder.data.name, spreadsheet: sheet.data.properties.title, message: 'Đã kết nối. Máy chủ tự truy cập Sheets và Drive; không cần kết nối lại sau mỗi lần đăng nhập quản trị.' };
  } catch (error) {
    if (needsReconnect(error)) return { ...info, authorized: false, message: 'Quyền Google đã hết hạn hoặc bị thu hồi. Hãy bấm Cấp quyền Google để kết nối lại.' };
    return { ...info, message: 'Chưa truy cập được Chi tiết sản phẩm hoặc Ảnh SP. Kiểm tra quyền chia sẻ và việc bật Google Sheets API / Google Drive API.' };
  }
}
export async function uploadImage(file) {
  if (!file) throw new AppError(400, 'Vui lòng chọn ảnh.');
  if (!/\.(jpe?g|png|webp)$/i.test(file.originalname)) throw new AppError(400, 'Chỉ nhận JPG, PNG hoặc WebP.');
  let buffer;
  try {
    const input = sharp(file.buffer, { limitInputPixels: 40000000 });
    const info = await input.metadata();
    if (!['jpeg', 'png', 'webp'].includes(info.format) || (info.pages || 1) > 1) throw new Error('format');
    buffer = await input.rotate().webp({ quality: 88 }).toBuffer();
  } catch { throw new AppError(400, 'Ảnh không hợp lệ, có nhiều khung hoặc vượt 40 triệu pixel.'); }
  const { drive } = await googleApis();
  const result = await drive.files.create({ supportsAllDrives: true, requestBody: { name: file.originalname + '.webp', parents: [folderId] }, media: { mimeType: 'image/webp', body: Readable.from(buffer) }, fields: 'id' }, { timeout: 120000, retry: false });
  return result.data.id;
}
export async function imageStream(fileId) {
  const { drive } = await googleApis();
  return drive.files.get({ fileId, alt: 'media', supportsAllDrives: true }, { responseType: 'stream', timeout: 30000 });
}
export async function deleteImage(fileId) {
  const { drive } = await googleApis();
  try { await drive.files.delete({ fileId, supportsAllDrives: true }, { timeout: 30000, retry: false }); }
  catch (e) { if (e.response?.status !== 404) throw e; }
}
