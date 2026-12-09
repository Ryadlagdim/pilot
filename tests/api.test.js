import test from 'node:test';
import assert from 'node:assert/strict';
import { make } from './helpers.js';
import { handleApi } from '../src/api.js';
import { createServer } from '../server/server.js';

const call = (a, method, path, o = {}) => handleApi(a, { method, path, ...o });

test('api: products, filters, create, patch, adjust', async () => {
  const a = make();
  assert.ok((await call(a, 'GET', '/api/products')).json.length > 30);
  const low = (await call(a, 'GET', '/api/products', { query: { low: '1' } })).json;
  assert.ok(low.length > 0 && low.every((p) => p.stock <= p.reorderPoint));
  const created = await call(a, 'POST', '/api/products', { body: { sku: 'NEW-1', name: 'New thing', price: 10, stock: 5 } });
  assert.equal(created.status, 201);
  assert.equal((await call(a, 'POST', '/api/products', { body: { sku: 'NEW-1', name: 'dup', price: 1 } })).status, 409);
  assert.equal((await call(a, 'POST', '/api/products', { body: { name: 'bad' } })).status, 400);
  const id = created.json.id;
  assert.equal((await call(a, 'PATCH', `/api/products/${id}`, { body: { price: 12, stock: 9999 } })).json.stock, 5, 'stock cannot be patched directly');
  assert.equal((await call(a, 'POST', `/api/products/${id}/adjust`, { body: { delta: -9 } })).status, 400);
  assert.equal((await call(a, 'POST', `/api/products/${id}/adjust`, { body: { delta: 4 } })).json.stock, 9);
});

test('api: orders flow + errors', async () => {
  const a = make();
  const o = await call(a, 'POST', '/api/orders', { body: { items: [{ productId: 3, qty: 1 }] } });
  assert.equal(o.status, 201);
  assert.equal((await call(a, 'POST', `/api/orders/${o.json.id}/status`, { body: { status: 'paid' } })).json.status, 'paid');
  assert.equal((await call(a, 'POST', `/api/orders/${o.json.id}/status`, { body: { status: 'delivered' } })).status, 400);
  assert.equal((await call(a, 'GET', '/api/orders/999999')).status, 404);
  assert.equal((await call(a, 'POST', '/api/orders', { body: { items: [{ productId: 3, qty: 99999 }] } })).status, 400);
});

test('api: analytics, reorder, forecast, chat', async () => {
  const a = make();
  assert.ok((await call(a, 'GET', '/api/kpis')).json.revenue30 > 0);
  assert.ok((await call(a, 'GET', '/api/reorder')).json.length > 0);
  assert.equal((await call(a, 'GET', '/api/products/3/forecast', { query: { days: '7' } })).json.points.length, 7);
  assert.equal((await call(a, 'GET', '/api/analytics/top')).json.length, 10);
  const chat = await call(a, 'POST', '/api/chat', { body: { message: 'revenue this week', sessionId: 't1' } });
  assert.equal(chat.json.intent, 'ecom.revenue');
  assert.equal((await call(a, 'POST', '/api/chat', { body: { message: '  ' } })).status, 400);
  assert.equal((await call(a, 'GET', '/api/nope')).status, 404);
});

test('api: non-ecommerce preset hides stock endpoints but keeps chat', async () => {
  const a = make('support');
  assert.equal((await call(a, 'GET', '/api/products')).status, 404);
  assert.equal((await call(a, 'POST', '/api/chat', { body: { message: 'hello' } })).status, 200);
});

test('http server: serves UI, API, enforces API key, rejects bad JSON', async () => {
  const a = make();
  const srv = createServer(a, { apiKey: 'secret' });
  await new Promise((r) => srv.listen(0, r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const html = await fetch(base + '/');
    assert.equal(html.status, 200);
    assert.match(await html.text(), /Pilot/);
    assert.equal((await fetch(base + '/src/core/engine.js')).status, 200);
    assert.equal((await fetch(base + '/../package.json')).status, 404);
    assert.equal((await fetch(base + '/%2e%2e/package.json')).status, 404);
    assert.equal((await fetch(base + '/api/kpis')).status, 200);
    assert.equal((await fetch(base + '/api/chat', { method: 'POST', body: '{"message":"hi"}' })).status, 401);
    const ok = await fetch(base + '/api/chat', { method: 'POST', headers: { 'x-api-key': 'secret' }, body: JSON.stringify({ message: 'stock of yoga mat' }) });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).intent, 'ecom.stock');
    const bad = await fetch(base + '/api/chat', { method: 'POST', headers: { 'x-api-key': 'secret' }, body: '{oops' });
    assert.equal(bad.status, 400);
  } finally { srv.close(); }
});

test('api: teach, feedback, memory export/import, forget, clear', async () => {
  const a = make();
  const sessions = new Map();
  const c = (m, p, o = {}) => handleApi(a, { method: m, path: p, sessions, ...o });
  assert.equal((await c('POST', '/api/teach', { body: { q: 'ping', a: 'pong' } })).status, 201);
  assert.equal((await c('POST', '/api/teach', { body: { q: 'x' } })).status, 400);
  const r = (await c('POST', '/api/chat', { body: { message: 'ping', sessionId: 's1' } })).json;
  assert.equal(r.text, 'pong');
  assert.equal((await c('POST', '/api/feedback', { body: { sessionId: 's1', turn: r.turn, rating: 1 } })).status, 200);
  assert.equal((await c('POST', '/api/feedback', { body: { sessionId: 's1', turn: r.turn, rating: 5 } })).status, 400);
  assert.equal((await c('POST', '/api/feedback', { body: { sessionId: 'nope', turn: 1, rating: 1 } })).status, 404);
  const exp = (await c('GET', '/api/memory/export')).json;
  assert.equal((await c('GET', '/api/memory')).json.summary.taught, 1);
  await c('DELETE', '/api/memory');
  assert.equal((await c('GET', '/api/memory')).json.summary.taught, 0);
  await c('POST', '/api/memory/import', { body: { data: exp } });
  assert.equal((await c('GET', '/api/memory')).json.summary.taught, 1);
  assert.equal((await c('GET', '/api/ai')).json.enabled, false);
});
