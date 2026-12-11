import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { login, logout, requireAdmin } from './auth.js';
import { AppError, displayId, selectProducts, stockAfterSale, publicProduct } from './domain.js';
import * as db from './repository.js';
import * as google from './google.js';
import { readState, writeState } from './runtime.js';
const number = z.preprocess(value => value === '' || value === null || value === undefined ? NaN : value, z.coerce.number().int().min(0).max(1e12));
const productSchema = z.object({ kind: z.enum(['account', 'item']), name: z.string().trim().min(1).max(160).optional(), price: number, originalPrice: z.preprocess(v => v === '' || v === null || v === undefined ? null : v, number.nullable()), stock: z.coerce.number().int().min(0).max(1e6).default(0), status: z.enum(['active', 'hidden', 'sold']).default('active') }).superRefine((p, ctx) => {
  if (p.originalPrice !== null && p.originalPrice <= p.price) ctx.addIssue({ code: 'custom', message: 'Giá gốc phải lớn hơn giá bán.' });
  if (p.kind === 'item' && (!p.name || p.status === 'sold')) ctx.addIssue({ code: 'custom', message: 'Dịch vụ cần có tên và trạng thái đang bán hoặc ẩn.' });
});
const settingsSchema = z.object({ shopName: z.string().trim().min(1).max(80), phone: z.string().regex(/^0\d{9}$/), zalo: z.string().url().refine(v => { const u = new URL(v); return u.protocol === 'https:' && u.hostname === 'zalo.me' && !u.username && !u.password; }, 'Liên kết phải thuộc https://zalo.me/') });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 15, fieldSize: 4096 } });
export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY || 0));
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'blob:', 'data:'], scriptSrc: ["'self'"], styleSrc: ["'self'"], upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null } }, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: '32kb' }), cookieParser());
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== new URL(google.baseUrl).origin) return next(new AppError(403, 'Nguồn yêu cầu không hợp lệ.'));
  next();
});
app.get('/api/health', (req, res) => res.json({ ok: true, mode: 'google-admin' }));
app.get('/api/settings', async (req, res) => {
  let settings = db.defaults;
  try { settings = settingsSchema.parse(await db.settings()); } catch { /* Branding remains available before setup; product requests report setup errors. */ }
  res.json(settings);
});
app.get('/api/products', async (req, res) => res.json(selectProducts(await db.allProducts(), req.query)));
app.get('/api/products/:id/image', async (req, res) => {
  const p = (await db.productsForImages()).find(p => p.id === req.params.id && p.status === 'active');
  if (!p) throw new AppError(404, 'Không tìm thấy ảnh.');
  const result = await google.imageStream(p.imageId);
  res.type('webp'); result.data.on('error', () => res.destroy()); result.data.pipe(res);
});
app.post('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Đã thử đăng nhập quá nhiều. Hãy thử lại sau 15 phút.' } }), login);
app.get('/api/google/callback', async (req, res) => {
  try { await google.finishOAuth(req.query); res.redirect('/admin/?google=connected'); }
  catch (error) {
    const reason = error instanceof AppError ? error.code : 'GOOGLE_CALLBACK_FAILED';
    res.redirect('/admin/?google=error&reason=' + encodeURIComponent(reason || 'GOOGLE_CALLBACK_FAILED'));
  }
});
app.use('/api/admin', requireAdmin);
app.get('/api/admin/session', (req, res) => res.json({ csrf: req.adminSession.csrf }));
app.post('/api/admin/logout', logout);
app.get('/api/admin/google', async (req, res) => {
  const status = await google.connectionStatus();
  if (status.connected) {
    try { await db.allProducts(); await db.settings(); status.schemaReady = true; }
    catch (error) { status.schemaReady = false; status.schemaMessage = error instanceof AppError ? error.message : 'Chưa đọc được cấu trúc bảng. Kiểm tra lại trước khi khởi tạo.'; }
  }
  res.json(status);
});
app.post('/api/admin/google/connect', (req, res) => res.json({ url: google.startOAuth(req.adminSession) }));
app.post('/api/admin/google/initialize', async (req, res) => res.json(await db.locked(db.initialize)));
app.get('/api/admin/products', async (req, res) => res.json(selectProducts(await db.allProducts(), req.query, true)));
app.get('/api/admin/products/:id/image', async (req, res) => {
  const p = (await db.productsForImages()).find(p => p.id === req.params.id);
  if (!p) throw new AppError(404, 'Không tìm thấy ảnh.');
  const result = await google.imageStream(p.imageId); res.type('webp'); result.data.on('error', () => res.destroy()); result.data.pipe(res);
});
app.put('/api/admin/settings', async (req, res) => { const value = settingsSchema.parse(req.body); await db.locked(() => db.saveSettings(value)); res.json(value); });
function findProduct(products, id, revision) {
  const p = products.find(p => p.id === id);
  if (!p) throw new AppError(404, 'Sản phẩm không còn tồn tại.');
  if (p.revision !== revision) throw new AppError(409, 'Dữ liệu đã thay đổi. Tải lại danh sách trước khi sửa.');
  return p;
}
async function queueCleanup(id) {
  const ids = await readState('cleanup', []);
  if (!ids.includes(id)) await writeState('cleanup', [...ids, id]);
}
async function cleanup() {
  const ids = await readState('cleanup', []);
  if (!ids.length) return [];
  const referenced = new Set((await db.allProducts()).map(p => p.imageId));
  const remaining = [];
  for (const id of ids) {
    if (referenced.has(id)) continue;
    try { await google.deleteImage(id); } catch { remaining.push(id); }
  }
  await writeState('cleanup', remaining); return remaining;
}
app.get('/api/admin/cleanup', async (req, res) => res.json({ pending: (await readState('cleanup', [])).length }));
app.post('/api/admin/cleanup', async (req, res) => res.json({ pending: (await db.locked(cleanup)).length }));
app.post('/api/admin/products', upload.single('image'), async (req, res) => {
  const result = await db.locked(async () => {
    const kind = z.enum(['account', 'item']).parse(req.body.kind);
    if (!req.file) throw new AppError(400, 'Vui lòng chọn ảnh.');
    // Browsers send multipart filenames as UTF-8; decode Multer's latin1 representation.
    const filename = Buffer.from(req.file.originalname, 'latin1').toString('utf8').normalize('NFC');
    req.file.originalname = filename;
    const products = await db.allProducts();
    const matches = products.filter(p => p.kind === kind && p.filename === filename);
    if (matches.length > 1) throw new AppError(409, 'Có nhiều sản phẩm trùng tên ảnh. Hãy xử lý trong Sheets.');
    const existing = matches[0];
    if (existing && kind === 'item') throw new AppError(409, `Ảnh trùng tên với ${existing.id}. Hãy sửa dịch vụ đó hoặc đổi tên ảnh.`);
    // Account replacement never changes pricing or state implicitly.
    const input = existing || productSchema.parse(req.body);
    const sequence = existing?.sequence || await db.nextSequence(kind, products);
    const id = existing?.id || displayId(kind, sequence);
    const imageId = await google.uploadImage(req.file);
    const now = new Date().toISOString();
    const p = { ...input, kind, sequence, id, name: kind === 'account' ? `Tài Khoản Blox Fruits ${id}` : input.name, stock: kind === 'account' ? 1 : input.stock, filename, imageId, createdAt: existing?.createdAt || now, updatedAt: now };
    // Journal before commit: cleanup checks remote references before deleting anything.
    await queueCleanup(imageId);
    if (existing) await queueCleanup(existing.imageId);
    await db.saveProduct(p, existing);
    const pending = await cleanup();
    return { product: publicProduct({ ...p, revision: now }), replaced: !!existing, warning: pending.some(i => i !== imageId) ? 'Đã lưu; còn ảnh chờ xóa. Xem mục Dữ liệu Google.' : null };
  });
  res.status(201).json(result);
});
app.patch('/api/admin/products/:id', upload.single('image'), async (req, res) => {
  const result = await db.locked(async () => {
    const products = await db.allProducts(); const p = findProduct(products, req.params.id, req.body.revision);
    const input = productSchema.parse({ ...p, ...req.body, kind: p.kind });
    const next = { ...p, ...input, name: p.kind === 'account' ? p.name : input.name, updatedAt: new Date().toISOString() };
    if (req.file) {
      const filename = Buffer.from(req.file.originalname, 'latin1').toString('utf8').normalize('NFC'); req.file.originalname = filename;
      if (products.some(x => x.kind === p.kind && x.id !== p.id && x.filename === filename)) throw new AppError(409, 'Tên ảnh đang được sản phẩm khác sử dụng.');
      next.filename = filename; next.imageId = await google.uploadImage(req.file);
      await queueCleanup(next.imageId); await queueCleanup(p.imageId);
    }
    await db.saveProduct(next, p); const pending = await cleanup(); return { ok: true, warning: pending.length ? 'Đã lưu; còn ảnh chờ xóa. Xem mục Dữ liệu Google.' : null };
  }); res.json(result);
});
app.post('/api/admin/products/:id/sale', async (req, res) => {
  await db.locked(async () => { const p = findProduct(await db.allProducts(), req.params.id, req.body.revision); if (p.kind !== 'item') throw new AppError(400, 'Chỉ trừ lượt còn lại của dịch vụ.'); await db.saveProduct({ ...p, stock: stockAfterSale(p.stock, req.body.quantity), updatedAt: new Date().toISOString() }, p); });
  res.json({ ok: true });
});
app.delete('/api/admin/products/:id', async (req, res) => {
  const pending = await db.locked(async () => { const p = findProduct(await db.allProducts(), req.params.id, req.body.revision); await queueCleanup(p.imageId); await db.removeProduct(p); return cleanup(); });
  res.json({ ok: true, warning: pending.length ? 'Đã xóa sản phẩm; còn ảnh chờ xóa trong mục Dữ liệu Google.' : null });
});
app.use('/shared', express.static(resolve('src/shared')));
app.get('/logo.png', (req, res) => res.sendFile(resolve('src/assets/logo.png')));
app.get('/logo.jpg', (req, res) => res.redirect(301, '/logo.png'));
app.use('/admin', express.static(resolve('src/Backend')));
app.get(['/', '/index.html', '/san-pham', '/dich-vu', '/tai-khoan', '/item'], (req, res) => res.sendFile(resolve('index.html')));
app.use(express.static(resolve('src/Frontend')));
app.use((req, res) => res.status(404).json({ error: 'Không tìm thấy đường dẫn.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof z.ZodError) return res.status(400).json({ error: error.issues.map(x => x.message).join(' ') });
  if (error instanceof multer.MulterError) return res.status(400).json({ error: 'Ảnh tối đa 10 MB; mỗi yêu cầu chỉ nhận một ảnh.' });
  if (error instanceof AppError) return res.status(error.status).json({ error: error.message, code: error.code });
  if (google.needsReconnect(error)) return res.status(503).json({ error: 'Quyền Google đã hết hạn hoặc bị thu hồi. Mở Dữ liệu Google để cấp quyền lại.', code: 'GOOGLE_RECONNECT_REQUIRED' });
  console.error('Request failed:', req.method, req.path, error.name, error.response?.status || error.code || 'unknown');
  res.status(502).json({ error: 'Không thể hoàn tất kết nối dữ liệu. Kiểm tra quyền Google và tải lại danh sách trước khi thử lại.', code: 'UPSTREAM_ERROR' });
});
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.env.NODE_ENV === 'production' && !google.baseUrl.startsWith('https://')) throw new Error('Production requires HTTPS PUBLIC_URL.');
  app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', error => {
    if (error) { console.error('Không mở được máy chủ:', error.code); process.exitCode = 1; return; }
    console.log(`Hoàng Shop: ${google.baseUrl}`);
  });
}
