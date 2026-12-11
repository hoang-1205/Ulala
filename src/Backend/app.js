import { $, api, money, esc, theme, toast, pagination, bindDialog } from '/shared/ui.js';
theme(); document.querySelectorAll('dialog').forEach(dialog => bindDialog(dialog, () => dialog.id !== 'batch-dialog' || !running));
let csrf, kind = 'account', page = 1, products = [], editing = null, batch = [], running = false, stopped = false;
const adminApi = (path, options = {}) => api('/admin' + path, { ...options, headers: { ...options.headers, 'X-CSRF-Token': csrf } });
document.querySelectorAll('[data-close]').forEach(button => button.onclick = () => { if (!running) $('#' + button.dataset.close).close(); });
$('#batch-dialog').addEventListener('cancel', e => { if (running) e.preventDefault(); });
async function signedIn() {
  $('#login-section').hidden = true; $('#workspace').hidden = false; $('#logout').hidden = false;
  const query = new URLSearchParams(location.search);
  if (query.has('google')) {
    const messages = { OAUTH_STATE_INVALID: 'Liên kết cấp quyền đã hết hạn. Hãy bắt đầu lại.', GOOGLE_PERMISSION_DENIED: 'Bạn chưa cấp quyền Google. Có thể kết nối lại khi sẵn sàng.', GOOGLE_OFFLINE_REQUIRED: 'Google chưa cấp quyền truy cập ngoại tuyến. Hãy cấp quyền lại.', GOOGLE_SCOPES_REQUIRED: 'Cần chọn cả quyền Sheets và Drive khi cấp quyền.', GOOGLE_CLIENT_INVALID: 'Google từ chối OAuth Client. Kiểm tra Client ID và Client Secret trong .env.', GOOGLE_CODE_EXPIRED: 'Mã cấp quyền đã hết hạn hoặc đã dùng. Hãy bắt đầu kết nối lại.', GOOGLE_TOKEN_EXCHANGE_FAILED: 'Máy chủ chưa đổi được mã cấp quyền thành phiên Google. Kiểm tra mạng rồi kết nối lại.', GOOGLE_SCOPE_CHECK_FAILED: 'Chưa kiểm tra được quyền Google đã cấp. Hãy thử kết nối lại.', GOOGLE_SAVE_FAILED: 'Google đã cấp quyền nhưng máy chủ chưa lưu được phiên. Kiểm tra quyền ghi thư mục .runtime.' };
    const failed = query.get('google') === 'error';
    $('#oauth-result').textContent = failed ? messages[query.get('reason')] || 'Chưa hoàn tất kết nối Google. Kiểm tra cấu hình rồi thử lại.' : 'Đã lưu quyền Google trên máy chủ. Đang kiểm tra bảng tính và thư mục ảnh.';
    $('#oauth-result').className = failed ? 'notice error' : 'notice'; $('#oauth-result').hidden = false;
    history.replaceState(null, '', '/admin/?view=google');
    await showView('google');
  } else if (query.get('view') === 'google') await showView('google');
  else await load();
}
$('#login-form').onsubmit = async e => {
  e.preventDefault(); const button = $('#login-form button'); button.disabled = true; $('#login-error').hidden = true;
  try { const session = await api('/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); csrf = session.csrf; $('#password').value = ''; await signedIn(); }
  catch (error) { $('#login-error').textContent = error.message; $('#login-error').hidden = false; } finally { button.disabled = false; }
};
$('#logout').onclick = async () => { try { await adminApi('/logout', { method: 'POST' }); location.reload(); } catch (e) { toast(e.message, true); } };
api('/admin/session').then(async session => { csrf = session.csrf; await signedIn(); }).catch(() => {});
async function showView(view) {
  document.querySelectorAll('[data-view]').forEach(b => { const active = b.dataset.view === view; b.classList.toggle('active', active); if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#catalog-view').hidden = !['account', 'item'].includes(view); $('#google-view').hidden = view !== 'google'; $('#settings-view').hidden = view !== 'settings';
  if (['account', 'item'].includes(view)) { kind = view; page = 1; $('#admin-filters').reset(); $('#admin-title').textContent = kind === 'item' ? 'Dịch vụ' : 'Sản phẩm'; $('#add-product').textContent = kind === 'item' ? 'Thêm dịch vụ' : 'Đăng sản phẩm'; $('#catalog-hint').textContent = kind === 'item' ? 'Quản lý giá, số lượt còn lại và ghi nhận lượt đã bán.' : 'Mỗi ảnh là một sản phẩm. Đăng tối đa 100 ảnh mỗi lượt.'; $('#admin-filters [value="sold"]').hidden = kind === 'item'; await load(); }
  if (view === 'google') await checkGoogle();
  if (view === 'settings') { try { const s = await api('/settings'); for (const key of ['shopName', 'phone', 'zalo']) $(`#${key}`).value = s[key]; } catch (e) { toast(e.message, true); } }
}
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => showView(b.dataset.view));
let generation = 0;
async function load(next = page) {
  page = next; const current = ++generation; const query = new URLSearchParams(new FormData($('#admin-filters'))); query.set('kind', kind); query.set('page', page);
  $('#admin-products').innerHTML = '<p class="muted">Đang tải sản phẩm…</p>';
  try {
    const data = await adminApi('/products?' + query); if (current !== generation) return; products = data.products;
    $('#admin-count').textContent = `${data.total.toLocaleString('vi-VN')} sản phẩm trong danh sách`;
    $('#admin-products').innerHTML = products.length ? `<table><thead><tr><th>Ảnh</th><th>${kind === 'item' ? 'Dịch vụ' : 'Sản phẩm'}</th><th>Giá bán</th><th>${kind === 'item' ? 'Lượt còn' : 'Trạng thái'}</th><th>Thao tác</th></tr></thead><tbody>${products.map(p => `<tr><td><img class="thumb" src="/api/admin/products/${encodeURIComponent(p.id)}/image?v=${esc(p.revision)}" alt="${esc(p.name)}" loading="lazy"></td><td><strong>${esc(p.name)}</strong><span class="muted">${esc(p.id)}</span></td><td>${money(p.price)}</td><td>${kind === 'item' ? p.stock + ' · ' : ''}${({ active: 'Đang bán', hidden: 'Đã ẩn', sold: 'Đã bán' })[p.status]}</td><td><button class="secondary" data-edit="${esc(p.id)}">Chỉnh sửa</button></td></tr>`).join('')}</tbody></table>` : `<div class="state"><h3>Chưa có ${kind === 'item' ? 'dịch vụ' : 'sản phẩm'}</h3><p>Đăng ${kind === 'item' ? 'dịch vụ' : 'sản phẩm'} để bắt đầu.</p></div>`;
    document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => edit(products.find(p => p.id === b.dataset.edit)));
    pagination(data, load);
  } catch (e) {
    if (current !== generation) return;
    products = []; $('#admin-count').textContent = 'Chưa tải được danh sách sản phẩm';
    $('#admin-products').innerHTML = `<div class="admin-recovery"><h2>Cần kiểm tra nguồn dữ liệu</h2><p class="muted">${esc(e.message)}</p><div class="actions"><button class="primary" id="open-google">Mở Dữ liệu Google</button><button class="secondary" id="retry-products">Thử tải lại</button></div></div>`;
    $('#open-google').onclick = () => showView('google'); $('#retry-products').onclick = () => load();
    $('#pagination').replaceChildren(); if (e.status === 401) { $('#workspace').hidden = true; $('#login-section').hidden = false; $('#logout').hidden = true; }
  }
}
$('#admin-filters').onsubmit = e => { e.preventDefault(); load(1); };
$('#refresh-products').onclick = () => load();
$('#add-product').onclick = () => { if (kind === 'account') $('#batch-dialog').showModal(); else edit(null); };
function edit(p) {
  editing = p; $('#edit-form').reset(); $('#sale-form').reset(); $('#edit-error').hidden = true;
  resetImagePreview();
  $('#edit-title').textContent = p ? `Chỉnh sửa ${p.id}` : 'Thêm dịch vụ mới';
  $('#edit-form [type="submit"]').textContent = kind === 'item' ? 'Lưu dịch vụ' : 'Lưu sản phẩm';
  $('#item-name-field').hidden = kind !== 'item'; $('#item-name').required = kind === 'item'; $('#stock-field').hidden = kind !== 'item';
  $('#status-options [value="sold"]').closest('label').hidden = kind === 'item'; $('#status-options [value="sold"]').disabled = kind === 'item'; $('#delete-product').hidden = !p; $('#sale-form').hidden = !p || kind !== 'item'; $('#image').required = !p;
  if (p) for (const key of ['name', 'price', 'originalPrice', 'stock', 'status']) $('#edit-form').elements[key].value = p[key] ?? '';
  $('#edit-dialog').showModal();
}
$('#edit-form').onsubmit = async e => {
  e.preventDefault(); const submit = $('#edit-form [type="submit"]'); submit.disabled = true; $('#edit-error').hidden = true;
  try { const data = new FormData(e.target); data.set('kind', kind); if (!data.get('image')?.size) data.delete('image'); if (editing) data.set('revision', editing.revision); const result = await adminApi('/products' + (editing ? '/' + encodeURIComponent(editing.id) : ''), { method: editing ? 'PATCH' : 'POST', body: data }); $('#edit-dialog').close(); toast(result.warning || 'Đã lưu sản phẩm.'); load(); }
  catch (error) { $('#edit-error').textContent = error.message; $('#edit-error').hidden = false; } finally { submit.disabled = false; }
};
$('#sale-form').onsubmit = async e => { e.preventDefault(); const button = $('#sale-form button'); button.disabled = true; try { await adminApi(`/products/${encodeURIComponent(editing.id)}/sale`, { method: 'POST', body: { revision: editing.revision, quantity: Number(new FormData(e.target).get('quantity')) } }); $('#edit-dialog').close(); toast('Đã ghi nhận số lượng bán.'); load(); } catch (e) { toast(e.message, true); } finally { button.disabled = false; } };
$('#delete-product').onclick = () => $('#confirm-dialog').showModal();
$('#confirm-delete').onclick = async () => { $('#confirm-delete').disabled = true; try { const result = await adminApi('/products/' + encodeURIComponent(editing.id), { method: 'DELETE', body: { revision: editing.revision } }); $('#confirm-dialog').close(); $('#edit-dialog').close(); toast(result.warning || 'Đã xóa sản phẩm và ảnh.'); load(1); } catch (e) { toast(e.message, true); } finally { $('#confirm-delete').disabled = false; } };
$('#batch-files').onchange = e => {
  if (running) return;
  const files = [...e.target.files];
  if (files.length > 100 || files.some(f => f.size > 10 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(f.name))) { toast('Chọn tối đa 100 ảnh JPG, PNG, WebP; mỗi ảnh tối đa 10 MB.', true); e.target.value = ''; return; }
  if (new Set(files.map(f => f.name.normalize('NFC'))).size !== files.length) { toast('Danh sách chọn có tên tệp trùng nhau. Hãy chọn lại.', true); e.target.value = ''; return; }
  $('#batch-files-selection').textContent = files.length ? `Đã chọn ${files.length} ảnh` : 'Chưa chọn ảnh';
  batch.forEach(row => URL.revokeObjectURL(row.url)); batch = files.map(file => ({ file, url: URL.createObjectURL(file), done: false }));
  $('#batch-list').innerHTML = batch.map((row, i) => `<div class="batch-row" data-row="${i}"><img src="${row.url}" alt="Xem trước ${esc(row.file.name)}"><span>${esc(row.file.name)}</span><label>Giá bán<input type="number" min="0" max="1000000000000" step="1" data-price="${i}" placeholder="Bắt buộc nếu mới"></label><label>Giá gốc<input type="number" min="0" max="1000000000000" step="1" data-original="${i}" placeholder="Tùy chọn"></label><span class="result" id="result-${i}"></span></div>`).join('');
  $('#submit-batch').disabled = !batch.length; $('#submit-batch').textContent = 'Đăng các ảnh đã chọn'; $('#batch-progress').textContent = '';
};
$('#stop-batch').onclick = () => { stopped = true; $('#stop-batch').disabled = true; };
$('#submit-batch').onclick = async () => {
  running = true; stopped = false; $('#submit-batch').disabled = true; $('#batch-files').disabled = true; $('#stop-batch').hidden = false; $('#stop-batch').disabled = false;
  $('#batch-list').querySelectorAll('input').forEach(el => el.disabled = true);
  for (let i = 0; i < batch.length; i++) {
    if (stopped) break; const row = batch[i]; if (row.done) continue;
    $('#batch-progress').textContent = `Đang xử lý ảnh ${i + 1}/${batch.length}…`; $(`#result-${i}`).textContent = 'Đang tải…';
    const data = new FormData(); data.set('kind', 'account'); data.set('image', row.file); data.set('originalPrice', $(`[data-original="${i}"]`).value);
    const price = $(`[data-price="${i}"]`).value; if (price !== '') data.set('price', price);
    try { const result = await adminApi('/products', { method: 'POST', body: data }); row.done = true; $(`#result-${i}`).textContent = `${result.replaced ? 'Đã thay ảnh' : 'Đã đăng'} ${result.product.id}${result.warning ? ' · ' + result.warning : ''}`; }
    catch (e) { $(`#result-${i}`).textContent = e.message; if (e.status === 401 || e.status >= 500) stopped = true; }
  }
  running = false; $('#batch-files').disabled = false; $('#stop-batch').hidden = true; $('#submit-batch').disabled = batch.every(r => r.done); $('#submit-batch').textContent = 'Thử lại các ảnh chưa thành công';
  $('#batch-list').querySelectorAll('input').forEach(el => el.disabled = false);
  $('#batch-progress').textContent = `Đã xử lý thành công ${batch.filter(r => r.done).length}/${batch.length} ảnh.${stopped ? ' Đã dừng.' : ''}`; load();
};
async function checkGoogle() {
  $('#google-status').textContent = 'Đang kiểm tra quyền truy cập…'; $('#google-badge').textContent = 'Đang kiểm tra';
  for (const id of ['check-google', 'connect-google', 'initialize-google', 'cleanup']) $('#' + id).disabled = true;
  try {
    const status = await adminApi('/google');
    $('#google-status').textContent = status.message; $('#google-badge').textContent = status.connected ? 'Đã kết nối' : 'Cần thiết lập';
    $('#connect-google').disabled = !status.configured; $('#connect-google').textContent = status.connected ? 'Đổi tài khoản Google' : 'Cấp quyền Google';
    $('#initialize-google').disabled = !status.connected || status.schemaReady;
    $('#initialize-google').textContent = status.schemaReady ? 'Đã có cấu trúc Sheets' : 'Khởi tạo cấu trúc Sheets';
    $('#schema-status').textContent = status.schemaReady ? 'Bảng tính đã sẵn sàng. Bạn có thể đăng sản phẩm và quản lý dịch vụ.' : !status.connected ? 'Sau khi cấp quyền Google, khởi tạo bảng tính để bắt đầu quản lý sản phẩm và dịch vụ.' : `${status.schemaMessage || ''} Khởi tạo chỉ thay tiêu đề của tab trống và thêm các tab hệ thống còn thiếu. Không ghi đè dữ liệu đang có.`;
    $('#spreadsheet-link').href = status.spreadsheetUrl; $('#folder-link').href = status.folderUrl;
    const cleanup = await adminApi('/cleanup'); $('#cleanup-status').textContent = `${cleanup.pending} ảnh đang chờ kiểm tra và xóa.`;
    $('#cleanup').disabled = !status.connected || !cleanup.pending;
  } catch (e) { $('#google-status').textContent = e.message; $('#google-badge').textContent = 'Chưa kiểm tra được'; }
  finally { $('#check-google').disabled = false; }
}
$('#check-google').onclick = checkGoogle;
$('#connect-google').onclick = async () => { $('#connect-google').disabled = true; try { const { url } = await adminApi('/google/connect', { method: 'POST' }); location.href = url; } catch (e) { toast(e.message, true); $('#connect-google').disabled = false; } };
$('#initialize-google').onclick = async () => { $('#initialize-google').disabled = true; try { await adminApi('/google/initialize', { method: 'POST' }); toast('Đã chuẩn bị cấu trúc Google Sheets.'); await checkGoogle(); } catch (e) { toast(e.message, true); $('#initialize-google').disabled = false; } };
$('#cleanup').onclick = async () => { $('#cleanup').disabled = true; try { const result = await adminApi('/cleanup', { method: 'POST' }); $('#cleanup-status').textContent = `${result.pending} ảnh còn chờ xử lý.`; toast(result.pending ? 'Một số ảnh chưa xóa được. Hãy kiểm tra quyền Google.' : 'Đã xử lý xong ảnh chờ.'); } catch (e) { toast(e.message, true); } finally { $('#cleanup').disabled = false; } };
$('#settings-form').onsubmit = async e => { e.preventDefault(); const button = $('#settings-form button'); button.disabled = true; try { await adminApi('/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); toast('Đã lưu cài đặt cửa hàng.'); } catch (e) { toast(e.message, true); } finally { button.disabled = false; } };

let imagePreviewUrl;
function resetImagePreview() {
  if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
  imagePreviewUrl = null;
  $('#image-preview').replaceChildren(); $('#image-preview').hidden = true;
  $('#image-selection').textContent = 'Chưa chọn ảnh mới';
}
$('#image').addEventListener('change', () => {
  resetImagePreview();
  const file = $('#image').files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    $('#image').value = ''; toast('Chọn ảnh JPG, PNG hoặc WebP, tối đa 10 MB.', true); return;
  }
  imagePreviewUrl = URL.createObjectURL(file);
  $('#image-selection').textContent = file.name;
  $('#image-preview').innerHTML = `<img src="${imagePreviewUrl}" alt="Ảnh mới đã chọn"><button type="button" class="secondary" id="remove-image">Bỏ ảnh đã chọn</button>`;
  $('#image-preview').hidden = false;
  $('#remove-image').onclick = () => { $('#image').value = ''; resetImagePreview(); };
});
for (const id of ['batch-files', 'image']) {
  const input = $('#' + id), zone = $('#' + id + '-zone');
  let dragDepth = 0;
  zone.addEventListener('dragenter', e => { e.preventDefault(); if (!input.disabled) { dragDepth++; zone.classList.add('drag-over'); } });
  zone.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = input.disabled ? 'none' : 'copy'; });
  zone.addEventListener('dragleave', () => { if (--dragDepth <= 0) zone.classList.remove('drag-over'); });
  zone.addEventListener('drop', e => {
    e.preventDefault(); dragDepth = 0; zone.classList.remove('drag-over');
    if (input.disabled || (id === 'batch-files' && running)) return;
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    if ((!input.multiple && files.length !== 1) || files.length > 100) { toast(input.multiple ? 'Chọn tối đa 100 ảnh mỗi lượt.' : 'Chỉ thả một ảnh cho sản phẩm này.', true); return; }
    if (files.some(file => file.size > 10 * 1024 * 1024 || !/\.(jpe?g|png|webp)$/i.test(file.name))) { toast('Chỉ nhận ảnh JPG, PNG, WebP, tối đa 10 MB/ảnh.', true); return; }
    const transfer = new DataTransfer(); files.forEach(file => transfer.items.add(file));
    input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
// Prevent dropped files outside the target from replacing the current page.
for (const event of ['dragover', 'drop']) document.addEventListener(event, e => {
  if ([...e.dataTransfer.types].includes('Files')) e.preventDefault();
});
