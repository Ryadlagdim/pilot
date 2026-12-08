import test from 'node:test';
import assert from 'node:assert/strict';
import { make, NOW } from './helpers.js';
import * as L from '../src/packs/ecommerce/logic.js';

test('seed data is deterministic and sane', () => {
  const a = make(), b = make();
  assert.equal(a.store.col('orders').length, b.store.col('orders').length);
  assert.ok(a.store.col('products').length >= 30);
  assert.ok(a.store.col('orders').length > 500);
  for (const p of a.store.col('products')) assert.ok(p.stock >= 0);
});

test('adjustStock records movement and refuses negative stock', () => {
  const { store } = make();
  const p = store.get('products', 1);
  const before = p.stock;
  L.adjustStock(store, 1, 10, 'test', NOW);
  assert.equal(p.stock, before + 10);
  assert.equal(store.col('movements').at(-1).delta, 10);
  assert.throws(() => L.adjustStock(store, 1, -(before + 11), 'x', NOW), /Insufficient/);
  assert.throws(() => L.adjustStock(store, 1, 0, 'x', NOW));
});

test('orders decrement stock and cancelling restores it', () => {
  const { store } = make();
  const before = store.get('products', 3).stock;
  const o = L.createOrder(store, { customerId: 1, items: [{ productId: 3, qty: 2 }] }, NOW);
  assert.equal(store.get('products', 3).stock, before - 2);
  assert.equal(o.total, 2 * store.get('products', 3).price);
  L.setOrderStatus(store, o.id, 'cancelled', NOW);
  assert.equal(store.get('products', 3).stock, before);
  assert.throws(() => L.setOrderStatus(store, o.id, 'shipped', NOW), /Cannot go/);
});

test('cannot oversell and order creation is all-or-nothing', () => {
  const { store } = make();
  const s1 = store.get('products', 1).stock, s2 = store.get('products', 2).stock;
  assert.throws(() => L.createOrder(store, { items: [{ productId: 1, qty: 1 }, { productId: 2, qty: s2 + 5 }] }, NOW), /Insufficient/);
  assert.equal(store.get('products', 1).stock, s1);
  assert.throws(() => L.createOrder(store, { items: [] }, NOW));
  assert.throws(() => L.createOrder(store, { items: [{ productId: 1, qty: 0 }] }, NOW));
});

test('status machine', () => {
  const { store } = make();
  const o = L.createOrder(store, { items: [{ productId: 3, qty: 1 }] }, NOW);
  L.setOrderStatus(store, o.id, 'paid', NOW);
  L.setOrderStatus(store, o.id, 'shipped', NOW);
  L.setOrderStatus(store, o.id, 'delivered', NOW);
  assert.throws(() => L.setOrderStatus(store, o.id, 'cancelled', NOW));
});

test('forecast is non-negative, right length, and tracks real demand', () => {
  const { store } = make();
  const f = L.forecast(store, 3, 14, NOW);
  assert.equal(f.points.length, 14);
  assert.ok(f.points.every((p) => p.qty >= 0));
  const real = f.history.slice(-28).reduce((a, b) => a + b, 0) / 28;
  assert.ok(f.perDay > real * 0.5 && f.perDay < real * 1.8, `forecast ${f.perDay} vs recent ${real}`);
});

test('forecast of a product with no sales is zero, not NaN', () => {
  const { store } = make();
  const p = store.insert('products', { sku: 'X-1', name: 'Ghost', price: 10, cost: 5, stock: 3, reorderPoint: 2, minOrderQty: 1, category: 'General', active: true });
  const f = L.forecast(store, p.id, 7, NOW);
  assert.equal(f.total, 0);
  assert.ok(f.points.every((x) => Number.isFinite(x.qty)));
});

test('reorder suggestions respect MOQ, stock on order, and sort by urgency', () => {
  const { store } = make();
  const rows = L.reorderSuggestions(store, NOW);
  assert.ok(rows.length > 0);
  for (const r of rows) {
    const p = store.get('products', r.productId);
    assert.equal(r.suggestedQty % p.minOrderQty, 0);
    assert.ok(r.suggestedQty > 0);
  }
  const rank = { critical: 0, high: 1, normal: 2 };
  for (let i = 1; i < rows.length; i++) assert.ok(rank[rows[i - 1].urgency] <= rank[rows[i].urgency]);
});

test('receiving a purchase order adds stock and clears the suggestion', () => {
  const { store } = make();
  const first = L.reorderSuggestions(store, NOW).find((r) => r.urgency === 'critical');
  assert.ok(first);
  const po = L.createPurchaseOrder(store, { supplierId: first.supplierId, items: [{ productId: first.productId, qty: first.suggestedQty }] }, NOW);
  const mid = L.reorderSuggestions(store, NOW).find((r) => r.productId === first.productId);
  assert.ok(!mid || mid.suggestedQty < first.suggestedQty, 'on-order stock must reduce the suggestion');
  const before = store.get('products', first.productId).stock;
  L.receivePurchaseOrder(store, po.id, NOW);
  assert.equal(store.get('products', first.productId).stock, before + first.suggestedQty);
  assert.throws(() => L.receivePurchaseOrder(store, po.id, NOW));
});

test('analytics: top sellers, dead stock, ABC, recommendations, kpis', () => {
  const { store } = make();
  const top = L.topSellers(store, 30, NOW, 5);
  assert.equal(top.length, 5);
  assert.ok(top[0].units >= top[4].units);
  assert.ok(L.deadStock(store, 30, NOW).length >= 2);
  const abc = L.abcClassification(store, 90, NOW);
  assert.equal(abc[0].class, 'A');
  const kb = store.col('products').find((p) => p.sku === 'EL-002').id;
  const rec = L.recommend(store, kb);
  assert.equal(rec[0].name, 'Wireless Mouse');
  const k = L.kpis(store, NOW);
  assert.ok(k.revenue30 > 0 && k.stockValue > 0);
});
