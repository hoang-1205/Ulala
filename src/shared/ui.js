export const $ = (s, root = document) => root.querySelector(s);
export const money = n => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n);
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export async function api(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) { headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(options.body); }
  const response = await fetch('/api' + path, { ...options, headers });
  const data = await response.json();
  if (!response.ok) { const error = new Error(data.error || 'Không thể xử lý yêu cầu.'); error.status = response.status; error.code = data.code; throw error; }
  return data;
}
export function theme() {
  let value = 'light'; try { value = localStorage.getItem('nt-theme') || 'light'; } catch {}
  document.documentElement.dataset.theme = value;
  const button = $('#theme');
  const update = () => { button.textContent = document.documentElement.dataset.theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'; };
  update(); button.addEventListener('click', () => { const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('nt-theme', next); } catch {} update(); });
}
export function toast(message, error = false) {
  const el = $('#toast'); el.textContent = message; el.className = error ? 'toast error' : 'toast'; el.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.hidden = true; }, 6500);
}
export function pagination(data, handler) {
  const root = $('#pagination'); root.replaceChildren(); if (data.pages < 2) return;
  const pages = new Set([1, data.pages, data.page - 1, data.page, data.page + 1]);
  let last = 0;
  for (const page of [...pages].filter(n => n > 0 && n <= data.pages).sort((a, b) => a - b)) {
    if (page - last > 1) root.append(document.createTextNode('…'));
    const button = document.createElement('button'); button.textContent = page; button.setAttribute('aria-label', `Trang ${page}`); button.className = page === data.page ? 'primary' : 'secondary'; if (page === data.page) button.setAttribute('aria-current', 'page');
    button.onclick = () => handler(page); root.append(button); last = page;
  }
}
export function bindDialog(dialog, canClose = () => true) { dialog.addEventListener('click', e => { if (e.target === dialog && canClose()) { const r = dialog.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close(); } }); }
