import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { google } from 'googleapis';

const runtime = await mkdtemp(join(tmpdir(), 'nt-oauth-tests-'));
process.env.RUNTIME_DIR = runtime;
process.env.GOOGLE_SPREADSHEET_ID = 'test-product-sheet-id';
process.env.GOOGLE_ADMIN_SPREADSHEET_ID = 'test-admin-sheet-id';
process.env.GOOGLE_DRIVE_FOLDER_ID = 'test-image-folder-id';
process.env.GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
process.env.PUBLIC_URL = 'http://localhost:3000/';
const service = await import('../src/API/google.js');
const { readState } = await import('../src/API/runtime.js');
const requiredScopes = 'https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive';
const begin = () => new URL(service.startOAuth({ expires: Date.now() + 60000 })).searchParams;
after(async () => { await rm(runtime, { recursive: true }); });

test('OAuth requests offline access, exact callback, and unique state without exposing the secret', async () => {
  const status = await service.connectionStatus();
  assert.equal(status.configured, true); assert.equal(status.connected, false);
  const params = begin();
  assert.equal(params.get('access_type'), 'offline');
  assert.equal(params.get('redirect_uri'), 'http://localhost:3000/api/google/callback');
  assert.equal(params.get('scope'), requiredScopes);
  assert.notEqual(params.get('state'), begin().get('state'));
  assert.ok(!params.toString().includes('test-client-secret'));
});

test('canceled, expired and replayed OAuth states do not save a grant', async () => {
  const state = begin().get('state');
  await assert.rejects(service.finishOAuth({ state, error: 'access_denied' }), { code: 'GOOGLE_PERMISSION_DENIED' });
  await assert.rejects(service.finishOAuth({ state, code: 'test-code' }), { code: 'OAUTH_STATE_INVALID' });
  const expired = new URL(service.startOAuth({ expires: Date.now() - 1 })).searchParams.get('state');
  await assert.rejects(service.finishOAuth({ state: expired, code: 'test-code' }), { code: 'OAUTH_STATE_INVALID' });
  assert.equal(await readState('google'), null);
});

test('partial permission or missing refresh token cannot be reported as connected', async t => {
  const getToken = t.mock.method(google.auth.OAuth2.prototype, 'getToken', async () => ({ tokens: { refresh_token: 'test-refresh', scope: 'https://www.googleapis.com/auth/spreadsheets' } }));
  await assert.rejects(service.finishOAuth({ state: begin().get('state'), code: 'test-code' }), { code: 'GOOGLE_SCOPES_REQUIRED' });
  getToken.mock.mockImplementation(async () => ({ tokens: { access_token: 'test-access', scope: requiredScopes } }));
  await assert.rejects(service.finishOAuth({ state: begin().get('state'), code: 'test-code' }), { code: 'GOOGLE_OFFLINE_REQUIRED' });
  assert.equal(await readState('google'), null);
});
test('token exchange errors are actionable and never echo upstream credentials', async t => {
  t.mock.method(google.auth.OAuth2.prototype, 'getToken', async () => { const e = new Error('PRIVATE_SECRET'); e.response = { data: { error: 'invalid_client' } }; throw e; });
  await assert.rejects(service.finishOAuth({ state: begin().get('state'), code: 'test-code' }), error => error.code === 'GOOGLE_CLIENT_INVALID' && !error.message.includes('PRIVATE_SECRET'));
});
test('omitted scope response is checked with Google token info before saving', async t => {
  t.mock.method(google.auth.OAuth2.prototype, 'getToken', async () => ({ tokens: { access_token: 'test-access', refresh_token: 'test-refresh' } }));
  const info = t.mock.method(google.auth.OAuth2.prototype, 'getTokenInfo', async () => ({ scopes: requiredScopes.split(' ') }));
  await service.finishOAuth({ state: begin().get('state'), code: 'test-code' });
  assert.equal(info.mock.callCount(), 1);
  assert.equal((await readState('google')).scope, requiredScopes);
  assert.equal((await readState('google')).clientId, process.env.GOOGLE_CLIENT_ID);
});

test('changing OAuth project requires a fresh grant before using old tokens', async () => {
  const original = process.env.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_ID = 'new-project.apps.googleusercontent.com';
  try {
    await assert.rejects(service.getClient(), { code: 'GOOGLE_CLIENT_CHANGED' });
    const status = await service.connectionStatus();
    assert.equal(status.connected, false);
    assert.equal(status.authorized, false);
    assert.match(status.message, /Client|quyền cũ/);
  } finally { process.env.GOOGLE_CLIENT_ID = original; }
});

test('grant survives module restart and refreshes expired access without another sign-in', async t => {
  t.mock.method(google.auth.OAuth2.prototype, 'getToken', async () => ({ tokens: { access_token: 'test-expired-access', refresh_token: 'test-refresh', expiry_date: 1, scope: requiredScopes } }));
  await service.finishOAuth({ state: begin().get('state'), code: 'test-code' });
  const restarted = await import('../src/API/google.js?oauth-restart-test');
  const auth = await restarted.getClient();
  const request = t.mock.method(auth.transporter, 'request', async options => {
    assert.equal(String(options.url), 'https://oauth2.googleapis.com/token');
    const body = new URLSearchParams(options.data);
    assert.equal(body.get('grant_type'), 'refresh_token');
    assert.equal(body.get('refresh_token'), 'test-refresh');
    return { data: { access_token: 'test-refreshed-access', token_type: 'Bearer', expires_in: 3600 } };
  });
  assert.equal((await auth.getAccessToken()).token, 'test-refreshed-access');
  assert.equal(request.mock.callCount(), 1);
  assert.equal((await readState('google')).refresh_token, 'test-refresh');
});

test('Google status checks the private ADMIN sheet before reporting connected', async t => {
  t.mock.method(google, 'drive', () => ({ files: { get: async ({ fileId }) => ({ data: fileId === service.folderId ? { name: 'Ảnh SP', mimeType: 'application/vnd.google-apps.folder', capabilities: { canAddChildren: true } } : { capabilities: { canEdit: true } } }) } }));
  let adminReadable = false;
  t.mock.method(google, 'sheets', () => ({ spreadsheets: {
    get: async () => ({ data: { properties: { title: 'Chi tiết sản phẩm' } } }),
    batchUpdate: async () => ({}),
    values: { get: async () => {
      if (!adminReadable) { const error = new Error('private'); error.response = { status: 403 }; throw error; }
      return { data: { values: [['Tên TK', 'Mật khẩu', 'Trạng thái', 'Số lần sai']] } };
    }, batchGet: async () => ({}), update: async () => ({}) }
  } }));
  const unavailable = await service.connectionStatus();
  assert.equal(unavailable.connected, false);
  assert.match(unavailable.message, /Tài khoản đăng nhập/);
  adminReadable = true;
  const ready = await service.connectionStatus();
  assert.equal(ready.connected, true);
});

test('expired or revoked permission gives a safe reconnect status', async t => {
  t.mock.method(google, 'drive', () => ({ files: { get: async () => { const error = new Error('PRIVATE_TOKEN_SHOULD_NOT_LEAK'); error.response = { status: 400, data: { error: 'invalid_grant' } }; throw error; } } }));
  const ok = async () => ({ data: {} });
  t.mock.method(google, 'sheets', () => ({ spreadsheets: { get: ok, batchUpdate: ok, values: { get: ok, batchGet: ok, update: ok } } }));
  const status = await service.connectionStatus();
  assert.equal(status.connected, false); assert.equal(status.configured, true); assert.equal(status.authorized, false);
  assert.match(status.message, /hết hạn|thu hồi/);
  assert.ok(!JSON.stringify(status).includes('PRIVATE_TOKEN'));
});
