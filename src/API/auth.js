import { randomBytes, scryptSync } from 'node:crypto';
import { authenticateAdmin } from './admin-accounts.js';
import { AppError } from './domain.js';
const sessions = new Map();
const ttl = 8 * 60 * 60 * 1000;
const secure = process.env.NODE_ENV === 'production';
export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') };
}
export async function login(req, res) {
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  if (!username || username.length > 100 || !password || password.length > 256) throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng.');
  let admin;
  try { admin = await authenticateAdmin(username, password); }
  catch (error) {
    if (['ACCOUNT_LOCKED', 'ACCOUNT_DISABLED'].includes(error.code)) {
      for (const [key, session] of sessions) if (session.username === username) { session.expires = 0; sessions.delete(key); }
    }
    throw error;
  }
  const token = randomBytes(32).toString('hex');
  const csrf = randomBytes(32).toString('hex');
  if (req.cookies.nt_session) sessions.delete(req.cookies.nt_session);
  sessions.set(token, { username, csrf, expires: Date.now() + ttl });
  res.cookie('nt_session', token, { httpOnly: true, secure, sameSite: 'strict', maxAge: ttl, path: '/' });
  res.json({ csrf, username: admin.username });
}
export function requireAdmin(req, res, next) {
  const session = sessions.get(req.cookies.nt_session);
  if (!session || session.expires < Date.now()) { sessions.delete(req.cookies.nt_session); return next(new AppError(401, 'Vui lòng đăng nhập lại.')); }
  if (!['GET', 'HEAD'].includes(req.method) && req.get('X-CSRF-Token') !== session.csrf) return next(new AppError(403, 'Phiên làm việc không hợp lệ. Tải lại trang và thử lại.'));
  req.adminSession = session;
  next();
}
export function logout(req, res) { const session = sessions.get(req.cookies.nt_session); if (session) session.expires = 0; sessions.delete(req.cookies.nt_session); res.clearCookie('nt_session', { path: '/' }); res.json({ ok: true }); }
setInterval(() => { for (const [key, s] of sessions) if (s.expires < Date.now()) sessions.delete(key); }, 60000).unref();
