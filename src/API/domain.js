export class AppError extends Error {
  constructor(status, message, code = 'INVALID_REQUEST') { super(message); this.status = status; this.code = code; }
}
export const limits = { account: 9999999, item: 99999 };
export function displayId(kind, sequence) {
  if (!(kind in limits) || !Number.isInteger(sequence) || sequence < 1 || sequence > limits[kind]) throw new AppError(409, 'Đã hết dải ID hoặc ID không hợp lệ.');
  return '#' + String(sequence).padStart(kind === 'account' ? 7 : 5, '0');
}
export function prices(price, quantity = 1) {
  if (!Number.isSafeInteger(price) || price < 0 || price > 1e12 || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1e6) throw new AppError(400, 'Giá hoặc số lượng không hợp lệ.');
  const atm = price * quantity;
  const card = Math.round(price * 1.2) * quantity;
  if (!Number.isSafeInteger(atm) || !Number.isSafeInteger(card)) throw new AppError(400, 'Tổng tiền vượt giới hạn tính toán chính xác.');
  return { atm, card };
}
export function stockAfterSale(stock, sold) {
  if (!Number.isSafeInteger(sold) || sold < 1 || sold > stock) throw new AppError(409, 'Số lượng bán phải lớn hơn 0 và không vượt quá tồn kho.');
  return stock - sold;
}
export function publicProduct(p) {
  return { id: p.id, kind: p.kind, name: p.name, price: p.price, originalPrice: p.originalPrice, stock: p.stock, createdAt: p.createdAt, revision: p.revision, image: `/api/products/${encodeURIComponent(p.id)}/image?v=${encodeURIComponent(p.revision)}`, ...prices(p.price) };
}
export function selectProducts(products, query, admin = false) {
  const kind = query.kind === 'item' ? 'item' : 'account';
  const q = String(query.q || '').normalize('NFC').toLocaleLowerCase('vi');
  const min = query.min === undefined || query.min === '' ? 0 : Number(query.min);
  const max = query.max === undefined || query.max === '' ? Infinity : Number(query.max);
  const page = Number(query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isFinite(min) || min < 0 || Number.isNaN(max) || max < min) throw new AppError(400, 'Khoảng giá hoặc số trang không hợp lệ.');
  const filtered = products.filter(p => p.kind === kind && (admin ? (!query.status || p.status === query.status) : p.status === 'active') && p.price >= min && p.price <= max && `${p.id} ${p.name}`.toLocaleLowerCase('vi').includes(q)).sort((a, b) => b.sequence - a.sequence);
  const total = filtered.length;
  return { products: filtered.slice((page - 1) * 24, page * 24).map(p => admin ? { ...p, ...publicProduct(p) } : publicProduct(p)), total, page, pages: Math.ceil(total / 24), pageSize: 24 };
}
