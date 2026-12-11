// Local bootstrap/recovery: Google access must exist before reading private bảng Tài khoản đăng nhập.
import { createServer } from 'node:http';
import { baseUrl, oauthConfigured, startOAuth, finishOAuth } from '../src/API/google.js';
import { AppError } from '../src/API/domain.js';

const target = new URL(baseUrl);
if (!oauthConfigured()) {
  console.error('Điền GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong .env trước khi kết nối.');
  process.exitCode = 1;
} else if (target.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(target.hostname)) {
  console.error('Lệnh này dùng trên máy cá nhân với PUBLIC_URL=http://localhost:3000. Cấp quyền tại máy cá nhân rồi chuyển .runtime/google.json riêng tư sang máy chủ, không đưa vào Git.');
  process.exitCode = 1;
} else {
  const session = { expires: Date.now() + 10 * 60 * 1000 };
  let busy = false;
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const url = new URL(req.url, baseUrl);
    if (req.method !== 'GET' || url.pathname !== '/api/google/callback') { res.writeHead(404); res.end('Mở liên kết cấp quyền được in trong terminal.'); return; }
    if (busy) { res.writeHead(409); res.end('Đang xử lý cấp quyền.'); return; }
    busy = true;
    try {
      await finishOAuth(Object.fromEntries(url.searchParams));
      res.end('Đã lưu quyền Google thành công. Quay lại terminal chạy npm start, rồi đăng nhập bằng tài khoản trong bảng Tài khoản đăng nhập → ADMIN.');
      console.log('Đã lưu quyền Google. Chạy npm start rồi mở /admin/ và đăng nhập bằng bảng Tài khoản đăng nhập → ADMIN.');
      clearTimeout(timer); server.close();
    } catch (error) {
      res.writeHead(error instanceof AppError ? error.status : 503);
      const message = error instanceof AppError ? error.message : 'Chưa hoàn tất kết nối Google.';
      res.end(message + '\nQuay lại terminal và mở liên kết mới.');
      console.error(message);
      console.log('Mở liên kết mới:\n' + startOAuth(session));
    } finally { busy = false; }
  });
  const timer = setTimeout(() => { console.error('Liên kết hết hạn sau 10 phút. Chạy lại npm run connect:google.'); session.expires = 0; server.close(); }, 10 * 60 * 1000);
  timer.unref();
  server.on('error', error => {
    clearTimeout(timer);
    console.error(error.code === 'EADDRINUSE' ? 'Cổng đang được website sử dụng. Nhấn Ctrl+C ở cửa sổ npm start, rồi chạy lại npm run connect:google.' : 'Không mở được máy chủ kết nối Google.');
    process.exitCode = 1;
  });
  process.on('SIGINT', () => { session.expires = 0; clearTimeout(timer); server.close(); });
  server.listen(Number(target.port || 80), target.hostname, () => {
    console.log('Mở liên kết sau, chọn Gmail có quyền sửa bảng Chi tiết sản phẩm, đọc bảng Tài khoản đăng nhập và tải ảnh vào Ảnh SP:');
    console.log(startOAuth(session));
    console.log('Giữ terminal này mở đến khi trình duyệt báo Đã lưu quyền Google thành công.');
  });
}
