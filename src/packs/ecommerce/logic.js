// E-commerce + inventory logic. Pure functions over a Store, no UI, no chat.
import { addDays, isoDate } from '../../core/text.js';

export const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'];
const NEXT = { pending: ['paid', 'cancelled'], paid: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };

const day = (iso) => iso.slice(0, 10);

export function getProduct(store, ref) {
  if (typeof ref === 'number') return store.get('products', ref);
  return store.col('products').find((p) => p.sku.toLowerCase() === String(ref).toLowerCase()) || null;
}

export function listProducts(store, { q, category, lowOnly, minPrice, maxPrice, limit = 50 } = {}) {
  let rows = store.col('products').filter((p) => p.active !== false);
  if (category) rows = rows.filter((p) => p.category.toLowerCase() === category.toLowerCase());
  if (minPrice != null) rows = rows.filter((p) => p.price >= minPrice);
  if (maxPrice != null) rows = rows.filter((p) => p.price <= maxPrice);
  if (lowOnly) rows = rows.filter((p) => p.stock <= p.reorderPoint);
  if (q) {
    const s = q.toLowerCase();
    rows = rows.filter((p) => `${p.sku} ${p.name} ${p.nameFr || ''} ${p.category}`.toLowerCase().includes(s));
  }
  return rows.slice(0, limit);
}

export function adjustStock(store, productId, delta, reason, now = new Date()) {
  const p = store.get('products', productId);
  if (!p) throw new Error('Product not found');
  if (!Number.isInteger(delta) || delta === 0) throw new Error('delta must be a non-zero integer');
  if (p.stock + delta < 0) throw new Error(`Insufficient stock for ${p.name} (have ${p.stock})`);
  p.stock += delta;
  store.insert('movements', { productId, delta, reason, ts: now.toISOString() });
  return p;
}

export function createOrder(store, { customerId = null, items }, now = new Date()) {
  if (!items?.length) throw new Error('Order needs at least one item');
  for (const it of items) {
    const p = store.get('products', it.productId);
    if (!p) throw new Error(`Product ${it.productId} not found`);
    if (!Number.isInteger(it.qty) || it.qty < 1) throw new Error('qty must be a positive integer');
    if (p.stock < it.qty) throw new Error(`Insufficient stock for ${p.name} (have ${p.stock}, need ${it.qty})`);
  }
  const lines = items.map((it) => ({ productId: it.productId, qty: it.qty, price: store.get('products', it.productId).price }));
  const total = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const o = store.insert('orders', { customerId, status: 'pending', createdAt: now.toISOString(), updatedAt: now.toISOString(), total, items: lines });
  for (const l of lines) adjustStock(store, l.productId, -l.qty, `order #${o.id}`, now);
  return o;
}

export function setOrderStatus(store, id, status, now = new Date()) {
  const o = store.get('orders', id);
  if (!o) throw new Error('Order not found');
  if (!STATUSES.includes(status)) throw new Error(`Unknown status ${status}`);
  if (!NEXT[o.status].includes(status)) throw new Error(`Cannot go from ${o.status} to ${status}`);
  if (status === 'cancelled') for (const l of o.items) adjustStock(store, l.productId, l.qty, `cancel order #${o.id}`, now);
  return store.update('orders', id, { status, updatedAt: now.toISOString() });
}

export function describeOrder(store, o) {
  const customer = o.customerId ? store.get('customers', o.customerId) : null;
  return {
    ...o,
    customer: customer?.name || null,
    lines: o.items.map((l) => {
      const p = store.get('products', l.productId);
      return { ...l, name: p?.name, nameFr: p?.nameFr || p?.name };
    }),
  };
}

// ---------- analytics ----------

const live = (o) => o.status !== 'cancelled';

export function dailySeries(store, productId, days = 84, now = new Date()) {
  const map = new Map();
  for (const o of store.col('orders')) {
    if (!live(o)) continue;
    for (const l of o.items) if (l.productId === productId) map.set(day(o.createdAt), (map.get(day(o.createdAt)) || 0) + l.qty);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i--) out.push(map.get(isoDate(addDays(now, -i))) || 0);
  return out; // oldest -> newest
}

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const std = (a) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};

/** Exponential smoothing level x weekday seasonality x damped trend. */
export function forecast(store, productId, horizon = 14, now = new Date()) {
  const s = dailySeries(store, productId, 84, now);
  const alpha = 0.25;
  let level = mean(s.slice(0, 14));
  for (const x of s) level = alpha * x + (1 - alpha) * level;
  const total = mean(s);
  const idx = Array(7).fill(1);
  if (total > 0) {
    for (let w = 0; w < 7; w++) {
      const vals = s.filter((_, i) => new Date(addDays(now, -(s.length - 1 - i))).getUTCDay() === w);
      const raw = mean(vals) / total;
      idx[w] = Math.min(1.8, Math.max(0.5, 0.5 * raw + 0.5));
    }
  }
  const last = mean(s.slice(-28)),
    prev = mean(s.slice(-56, -28));
  const ratio = prev > 0 ? Math.min(1.4, Math.max(0.7, last / prev)) : 1;
  const trend = Math.pow(ratio, 0.25);
  const points = [];
  for (let i = 1; i <= horizon; i++) {
    const d = addDays(now, i);
    const v = Math.max(0, level * idx[d.getUTCDay()] * trend);
    points.push({ date: isoDate(d), qty: Math.round(v * 100) / 100 });
  }
  const sum = points.reduce((a, p) => a + p.qty, 0);
  return { productId, horizon, points, total: Math.round(sum), perDay: sum / horizon, sigma: std(s.slice(-28)), history: s };
}

export function openPurchaseQty(store, productId) {
  let q = 0;
  for (const po of store.col('purchaseOrders')) if (po.status === 'open') for (const l of po.items) if (l.productId === productId) q += l.qty;
  return q;
}

export function reorderSuggestions(store, now = new Date(), { reviewDays = 7, service = 1.65 } = {}) {
  const out = [];
  for (const p of store.col('products')) {
    if (p.active === false) continue;
    const sup = p.supplierId ? store.get('suppliers', p.supplierId) : null;
    const lead = sup?.leadTimeDays ?? 7;
    const f = forecast(store, p.id, lead + reviewDays, now);
    const safety = service * f.sigma * Math.sqrt(lead);
    const onOrder = openPurchaseQty(store, p.id);
    const target = f.total + safety;
    let need = target - p.stock - onOrder;
    const cover = f.perDay > 0 ? p.stock / f.perDay : null;
    if (need <= 0 && p.stock > p.reorderPoint) continue;
    if (need <= 0) need = Math.max(0, p.reorderPoint * 2 - p.stock - onOrder);
    if (need <= 0) continue;
    const moq = p.minOrderQty || 1;
    const qty = Math.ceil(need / moq) * moq;
    const urgency = p.stock <= 0 ? 'critical' : cover !== null && cover < lead ? 'critical' : cover !== null && cover < lead + reviewDays ? 'high' : 'normal';
    out.push({
      productId: p.id, sku: p.sku, name: p.name, nameFr: p.nameFr || p.name, stock: p.stock, onOrder, leadTimeDays: lead,
      avgDaily: Math.round(f.perDay * 100) / 100, daysOfCover: cover === null ? null : Math.round(cover * 10) / 10,
      suggestedQty: qty, estCost: Math.round(qty * p.cost * 100) / 100, supplierId: p.supplierId || null, supplier: sup?.name || null, urgency,
    });
  }
  const rank = { critical: 0, high: 1, normal: 2 };
  return out.sort((a, b) => rank[a.urgency] - rank[b.urgency] || (a.daysOfCover ?? 1e9) - (b.daysOfCover ?? 1e9));
}

export function createPurchaseOrder(store, { supplierId, items }, now = new Date()) {
  const sup = store.get('suppliers', supplierId);
  if (!sup) throw new Error('Supplier not found');
  const lines = items.map((i) => {
    const p = store.get('products', i.productId);
    if (!p) throw new Error(`Product ${i.productId} not found`);
    return { productId: p.id, qty: i.qty, unitCost: p.cost };
  });
  return store.insert('purchaseOrders', {
    supplierId, status: 'open', createdAt: now.toISOString(),
    expectedAt: addDays(now, sup.leadTimeDays).toISOString(), receivedAt: null, items: lines,
  });
}

export function receivePurchaseOrder(store, id, now = new Date()) {
  const po = store.get('purchaseOrders', id);
  if (!po) throw new Error('Purchase order not found');
  if (po.status !== 'open') throw new Error(`Purchase order is ${po.status}`);
  for (const l of po.items) adjustStock(store, l.productId, l.qty, `receive PO #${po.id}`, now);
  return store.update('purchaseOrders', id, { status: 'received', receivedAt: now.toISOString() });
}

export function revenue(store, days, now = new Date(), offset = 0) {
  const end = addDays(now, -offset);
  const start = isoDate(addDays(end, -(days - 1)));
  const endS = isoDate(end);
  const orders = store.col('orders').filter((o) => live(o) && day(o.createdAt) >= start && day(o.createdAt) <= endS);
  const total = orders.reduce((s, o) => s + o.total, 0);
  const units = orders.reduce((s, o) => s + o.items.reduce((a, l) => a + l.qty, 0), 0);
  return { days, orders: orders.length, total, units, aov: orders.length ? total / orders.length : 0 };
}

export function revenueByDay(store, days = 30, now = new Date()) {
  const m = new Map();
  for (const o of store.col('orders')) if (live(o)) m.set(day(o.createdAt), (m.get(day(o.createdAt)) || 0) + o.total);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const k = isoDate(addDays(now, -i));
    out.push({ date: k, total: Math.round((m.get(k) || 0) * 100) / 100 });
  }
  return out;
}

export function topSellers(store, days = 30, now = new Date(), limit = 5, by = 'units') {
  const start = isoDate(addDays(now, -(days - 1)));
  const m = new Map();
  for (const o of store.col('orders')) {
    if (!live(o) || day(o.createdAt) < start) continue;
    for (const l of o.items) {
      const r = m.get(l.productId) || { units: 0, revenue: 0 };
      r.units += l.qty;
      r.revenue += l.qty * l.price;
      m.set(l.productId, r);
    }
  }
  return [...m.entries()]
    .map(([id, r]) => ({ productId: id, name: store.get('products', id)?.name, nameFr: store.get('products', id)?.nameFr || store.get('products', id)?.name, ...r }))
    .sort((a, b) => b[by] - a[by])
    .slice(0, limit);
}

export function deadStock(store, days = 30, now = new Date()) {
  const sold = new Set(topSellers(store, days, now, 1e9).map((r) => r.productId));
  return store.col('products')
    .filter((p) => p.active !== false && p.stock > 0 && !sold.has(p.id))
    .map((p) => ({ productId: p.id, name: p.name, nameFr: p.nameFr || p.name, stock: p.stock, tiedUp: Math.round(p.stock * p.cost * 100) / 100 }))
    .sort((a, b) => b.tiedUp - a.tiedUp);
}

export function abcClassification(store, days = 90, now = new Date()) {
  const rows = topSellers(store, days, now, 1e9, 'revenue');
  const total = rows.reduce((s, r) => s + r.revenue, 0) || 1;
  let acc = 0;
  return rows.map((r) => {
    acc += r.revenue;
    return { ...r, share: r.revenue / total, class: acc - r.revenue < 0.8 * total ? 'A' : acc - r.revenue < 0.95 * total ? 'B' : 'C' };
  });
}

/** Products often bought together with `productId` (co-occurrence in orders). */
export function recommend(store, productId, limit = 4) {
  const m = new Map();
  let base = 0;
  for (const o of store.col('orders')) {
    if (!live(o) || !o.items.some((l) => l.productId === productId)) continue;
    base++;
    for (const l of o.items) if (l.productId !== productId) m.set(l.productId, (m.get(l.productId) || 0) + 1);
  }
  return [...m.entries()]
    .map(([id, n]) => ({ productId: id, name: store.get('products', id)?.name, nameFr: store.get('products', id)?.nameFr || store.get('products', id)?.name, together: n, rate: base ? n / base : 0 }))
    .filter((r) => store.get('products', r.productId)?.stock > 0)
    .sort((a, b) => b.together - a.together)
    .slice(0, limit);
}

export function kpis(store, now = new Date()) {
  const r30 = revenue(store, 30, now), p30 = revenue(store, 30, now, 30);
  const products = store.col('products').filter((p) => p.active !== false);
  return {
    revenue30: r30.total, orders30: r30.orders, aov30: r30.aov,
    revenueChangePct: p30.total ? ((r30.total - p30.total) / p30.total) * 100 : null,
    stockValue: products.reduce((s, p) => s + p.stock * p.cost, 0),
    lowStock: products.filter((p) => p.stock > 0 && p.stock <= p.reorderPoint).length,
    outOfStock: products.filter((p) => p.stock <= 0).length,
    openOrders: store.col('orders').filter((o) => o.status === 'pending' || o.status === 'paid').length,
    products: products.length,
  };
}
