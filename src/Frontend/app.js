import { $, api, money, esc, theme, toast, pagination, bindDialog } from '/shared/ui.js';
theme(); bindDialog($('#detail'));
let settings = { zalo: 'https://zalo.me/0378755660' };
let products = [];
let selected;
let generation = 0;
const kind = ['/item', '/dich-vu'].includes(location.pathname.replace(/\/$/, '')) ? 'item' : 'account';
$(`[data-kind="${kind}"]`).classList.add('active');
$('#catalog-title').textContent = kind === 'item' ? 'Dịch vụ' : 'Sản phẩm';
const params = new URLSearchParams(location.search);
for (const name of ['q', 'min', 'max']) if (params.has(name)) $(`#${name}`).value = params.get(name);
function empty(title, message, retry = false) { return `<div class="state"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="6" width="18" height="15" rx="3"/><path d="M8 6V4a4 4 0 0 1 8 0v2M8 12h8"/></svg><h3>${esc(title)}</h3><p>${esc(message)}</p>${retry ? '<button id="retry" class="secondary">Thử lại</button>' : ''}</div>`; }
async function load(page = 1) {
  const current = ++generation;
  const query = new URLSearchParams(new FormData($('#filters'))); query.set('kind', kind); query.set('page', page);
  $('#products').innerHTML = empty('Đang tải sản phẩm…', 'Vui lòng chờ trong giây lát.'); $('#pagination').replaceChildren();
  try {
    const data = await api('/products?' + query);
    if (current !== generation) return;
    products = data.products; $('#result-count').textContent = `${data.total.toLocaleString('vi-VN')} sản phẩm · 24 sản phẩm mỗi trang`;
    const urlQuery = new URLSearchParams(query); urlQuery.delete('kind'); history.replaceState(null, '', location.pathname + '?' + urlQuery);
    $('#products').innerHTML = products.length ? products.map(p => `<button class="card" data-id="${esc(p.id)}" aria-label="Xem ${esc(p.name)}"><img src="${esc(p.image)}" alt="${esc(p.name)}" width="320" height="240" loading="lazy"><div class="card-body"><div class="card-id"><span class="product-code">#${esc(p.id.replace(/^#/, ''))}</span>${p.kind === 'item' && p.stock === 0 ? '<span class="small muted">Hết lượt</span>' : ''}</div><h3>${esc(p.name)}</h3><span class="price">${money(p.price)}</span>${p.originalPrice ? `<del class="old">${money(p.originalPrice)}</del>` : ''}${p.kind === 'item' ? `<div class="stock">Còn ${p.stock} lượt</div>` : ''}</div></button>`).join('') : empty('Chưa có sản phẩm phù hợp', 'Bạn có thể thay đổi từ khóa, khoảng giá hoặc quay lại sau khi shop cập nhật hàng.');
    $('#products').querySelectorAll('[data-id]').forEach(b => b.onclick = () => openDetail(products.find(p => p.id === b.dataset.id)));
    pagination(data, load);
  } catch (e) { if (current !== generation) return; $('#result-count').textContent = 'Chưa tải được danh sách'; $('#products').innerHTML = empty('Danh sách tạm thời chưa sẵn sàng', 'Vui lòng thử lại sau hoặc liên hệ shop qua Zalo.', true); $('#retry').onclick = () => load(page); }
}
function openDetail(p) {
  selected = p; const soldOut = p.kind === 'item' && p.stock === 0;
  $('#detail-title').textContent = p.name;
  $('#detail-body').innerHTML = `<div class="detail"><div class="product-gallery"><a class="button secondary enlarge-image" href="${esc(p.image)}" target="_blank" rel="noopener">Xem ảnh lớn</a><img src="${esc(p.image)}" alt="${esc(p.name)}"><div class="gallery-footer"><span>Ảnh ${p.kind === 'item' ? 'dịch vụ' : 'sản phẩm'}</span><span>1 / 1</span></div></div><div class="product-summary"><h3>${esc(p.name)}</h3><p class="product-code">Mã số: #${esc(p.id.replace(/^#/, ''))}</p><h4>Thông tin ${p.kind === 'item' ? 'dịch vụ' : 'sản phẩm'}</h4><dl class="product-facts"><div><dt>Game</dt><dd>Blox Fruits</dd></div><div><dt>Loại</dt><dd>${p.kind === 'item' ? 'Dịch vụ' : 'Sản phẩm'}</dd></div><div><dt>${p.kind === 'item' ? 'Lượt còn lại' : 'Trạng thái'}</dt><dd>${p.kind === 'item' ? `${p.stock} lượt` : 'Đang bán'}</dd></div></dl><div class="selling-price"><strong>${money(p.price)}</strong>${p.originalPrice ? `<del>${money(p.originalPrice)}</del>` : ''}<span>Giá bán / ${p.kind === 'item' ? 'dịch vụ' : 'sản phẩm'}</span></div>${p.kind === 'item' ? `<label class="quantity" for="quantity">Số lượng <input id="quantity" type="number" min="1" max="${p.stock || 1}" value="1" ${soldOut ? 'disabled' : ''}></label>` : ''}<div class="detail-actions">${soldOut ? '<button class="primary" disabled>Dịch vụ đã hết lượt</button>' : `<a class="button primary buy-now" id="buy-zalo" href="${esc(settings.zalo)}" target="_blank" rel="noopener">Mua ngay qua Zalo</a>`}<div class="payment-prices"><div class="payment-card"><span>Giá thẻ</span><strong id="total-card">${money(p.card)}</strong></div><div class="payment-atm"><span>Giá ATM</span><strong id="total-atm">${money(p.price)}</strong></div></div><button class="secondary" id="copy-message" ${soldOut ? 'disabled' : ''}>Sao chép tin nhắn mua</button></div></div></div><section class="service-details"><h3>Thông tin mua hàng</h3><p>Sao chép tin nhắn và gửi qua Zalo để shop xác nhận tình trạng ${p.kind === 'item' ? 'dịch vụ' : 'sản phẩm'}, thanh toán và bàn giao. ${p.kind === 'item' ? 'Chọn số lượng để xem tổng tiền.' : 'Xem ảnh lớn để kiểm tra thông tin trước khi mua.'}</p></section>`;
  if (p.kind === 'item') { $('#quantity').oninput = updateTotals; updateTotals(); }
  $('#copy-message').onclick = copyMessage;
  $('#detail').showModal();
}
function quantity() { const n = selected.kind === 'item' ? Number($('#quantity').value) : 1; return Number.isSafeInteger(n) && n >= 1 && (selected.kind !== 'item' || n <= selected.stock) ? n : null; }
function updateTotals() { const n = quantity(); $('#total-atm').textContent = n ? money(BigInt(selected.price) * BigInt(n)) : '—'; $('#total-card').textContent = n ? money(BigInt(selected.card) * BigInt(n)) : '—'; $('#copy-message').disabled = !n; }
async function copyMessage() {
  const n = quantity(); if (!n) return;
  const text = selected.kind === 'account' ? `Mình muốn mua ${selected.name}. Giá ATM: ${money(selected.price)}; giá thẻ: ${money(selected.card)}.` : `Mình muốn mua ${selected.name}, ID ${selected.id}, số lượng ${n}. Tổng ATM: ${money(BigInt(selected.price) * BigInt(n))}; tổng thẻ: ${money(BigInt(selected.card) * BigInt(n))}.`;
  try { await navigator.clipboard.writeText(text); toast('Đã sao chép. Mở Zalo và dán tin nhắn để gửi cho shop.'); }
  catch { toast('Trình duyệt chưa cho phép sao chép. Hãy cho phép quyền clipboard và thử lại.', true); }
}
$('#close-detail').onclick = () => $('#detail').close();
$('#filters').onsubmit = e => { e.preventDefault(); load(); };
$('#filters').onreset = () => setTimeout(() => load(), 0);
api('/settings').then(data => { settings = data; document.querySelectorAll('[data-shop]').forEach(el => el.textContent = data.shopName); document.querySelectorAll('[data-zalo]').forEach(el => el.href = data.zalo); $('#phone').textContent = data.phone; $('#phone').href = 'tel:' + data.phone; }).catch(() => {});
load(Number(params.get('page')) || 1);
