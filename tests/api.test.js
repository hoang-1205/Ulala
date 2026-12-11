import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { google } from 'googleapis';
const tempRuntime = await mkdtemp(join(tmpdir(), 'nt-shop-tests-'));
process.env.RUNTIME_DIR = tempRuntime;
process.env.GOOGLE_SPREADSHEET_ID = 'test-product-sheet-id';
process.env.GOOGLE_ADMIN_SPREADSHEET_ID = 'test-admin-sheet-id';
process.env.GOOGLE_DRIVE_FOLDER_ID = 'test-image-folder-id';
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.GOOGLE_CLIENT_SECRET;
const { app } = await import('../src/API/server.js');
const { writeState } = await import('../src/API/runtime.js');
const { hashPassword } = await import('../src/API/auth.js');
let server, base;
before(async () => { server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); }); base = 'http://127.0.0.1:' + server.address().port; });
after(async () => { await new Promise(resolve => server.close(resolve)); await rm(tempRuntime, { recursive: true }); });
test('real pages and assets are served', async () => {
  for (const route of ['/', '/index.html', '/san-pham', '/dich-vu', '/item', '/tai-khoan', '/admin/', '/admin/admin.css', '/shared/style.css', '/logo.png']) {
    const response = await fetch(base + route); assert.equal(response.status, 200, route); assert.ok(response.headers.get('content-security-policy'));
  }
});
test('the replacement logo is served as PNG and the old address points to it', async () => {
  const logo = await fetch(base + '/logo.png');
  assert.match(logo.headers.get('content-type'), /^image\/png/);
  assert.equal((await fetch(base + '/logo.jpg', { redirect: 'manual' })).headers.get('location'), '/logo.png');
});
test('new category links use the renamed public pages', async () => {
  const html = await (await fetch(base + '/san-pham')).text();
  assert.match(html, /href="\/san-pham" data-kind="account">Sản phẩm/);
  assert.match(html, /href="\/dich-vu" data-kind="item">Dịch vụ/);
});
test('default start restores the full admin, including valid status filters', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.start, /API\/server\.js$/);
  const html = await (await fetch(base + '/admin/')).text();
  for (const id of ['login-form', 'workspace', 'batch-dialog', 'edit-form', 'sale-form', 'settings-form']) assert.ok(html.includes(`id="${id}"`));
  for (const status of ['active', 'hidden', 'sold']) assert.ok(html.includes(`<option value="${status}">`));
  assert.ok(!html.includes('</option value='));
  assert.ok(!html.includes('Quản lý sản phẩm qua bot'));
  assert.equal((await (await fetch(base + '/api/health')).json()).mode, 'google-admin');
});
test('private runtime and env files are not served', async () => {
  for (const route of ['/.env', '/.runtime/admin.json', '/.runtime/google.json', '/client_secret_test.json', '/.secrets/google.json', '/API/server.js']) assert.equal((await fetch(base + route)).status, 404);
});
test('admin data requires login and cannot be modified cross origin', async () => {
  assert.equal((await fetch(base + '/api/admin/products')).status, 401);
  assert.equal((await fetch(base + '/api/admin/settings', { method: 'PUT', headers: { Origin: 'https://attacker.example', 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
});
test('unconfigured store returns a setup error, never fabricated product data', async () => {
  if (process.env.GOOGLE_CLIENT_ID) return;
  const response = await fetch(base + '/api/products'); assert.equal(response.status, 503);
  assert.ok((await response.json()).error);
});
test('local credentials cannot bypass private TKWEB when Google access is missing', async () => {
  await writeState('admin', { username: 'old-local-admin', ...hashPassword('local-only-password-123') });
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers: { Origin: 'http://localhost:3000', 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'old-local-admin', password: 'local-only-password-123' }) });
  assert.equal(response.status, 503); assert.equal((await response.json()).code, 'ADMIN_GOOGLE_REQUIRED');
  assert.equal(response.headers.get('set-cookie'), null);
});
test('TKWEB admin login issues HttpOnly cookie and validates CSRF, logout revokes session', async t => {
  process.env.GOOGLE_CLIENT_ID = 'test-client'; process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
  await writeState('google', { clientId: 'test-client', refresh_token: 'test-refresh', access_token: 'test-access', expiry_date: Date.now() + 3600000 });
  const ok = async () => ({ data: {} });
  t.mock.method(google, 'sheets', () => ({ spreadsheets: { get: ok, batchUpdate: ok, values: {
    batchGet: ok, update: ok, batchUpdate: ok,
    get: async options => {
      assert.equal(options.spreadsheetId, 'test-admin-sheet-id');
      assert.equal(options.range, "'ADMIN'!A:D"); assert.equal(options.valueRenderOption, 'FORMATTED_VALUE');
      return { data: { values: [['Tên TK', 'Mật khẩu'], ['test-admin', 'test-only-password-123']] } };
    }
  } } }));
  t.mock.method(google, 'drive', () => ({ files: { get: async () => { throw new Error('No real Google in tests'); } } }));
  const headers = { Origin: 'http://localhost:3000', 'Content-Type': 'application/json' };
  const oldLogin = await fetch(base + '/api/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: 'old-local-admin', password: 'local-only-password-123' }) });
  assert.equal(oldLogin.status, 401);
  const wrong = await fetch(base + '/api/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: 'test-admin', password: 'incorrect' }) });
  assert.equal(wrong.status, 401);
  const response = await fetch(base + '/api/auth/login', { method: 'POST', headers, body: JSON.stringify({ username: 'test-admin', password: 'test-only-password-123' }) });
  assert.equal(response.status, 200);
  const rawCookie = response.headers.get('set-cookie');
  assert.match(rawCookie, /HttpOnly/); assert.match(rawCookie, /SameSite=Strict/);
  const cookie = rawCookie.split(';')[0]; const { csrf } = await response.json();
  assert.equal((await fetch(base + '/api/admin/session', { headers: { Cookie: cookie } })).status, 200);
  const googleStatus = await (await fetch(base + '/api/admin/google', { headers: { Cookie: cookie } })).json();
  assert.equal(googleStatus.connected, false); assert.equal(googleStatus.configured, true);
  assert.ok(!('tokens' in googleStatus));
  assert.equal((await fetch(base + '/api/admin/google/connect', { method: 'POST', headers: { ...headers, Cookie: cookie } })).status, 403);
  assert.equal((await fetch(base + '/api/admin/logout', { method: 'POST', headers: { ...headers, Cookie: cookie } })).status, 403);
  assert.equal((await fetch(base + '/api/admin/logout', { method: 'POST', headers: { ...headers, Cookie: cookie, 'X-CSRF-Token': csrf } })).status, 200);
  assert.equal((await fetch(base + '/api/admin/session', { headers: { Cookie: cookie } })).status, 401);
});
test('failed OAuth callback returns to the admin with a safe recovery message', async () => {
  const response = await fetch(base + '/api/google/callback?state=invalid&code=do-not-echo', { redirect: 'manual' });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/admin/?google=error&reason=OAUTH_STATE_INVALID');
  assert.ok(!(await response.text()).includes('do-not-echo'));
});
