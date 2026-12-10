// Transport-independent REST router. Used by the Node server AND by the in-browser demo,
// so both behave identically.
import * as L from './packs/ecommerce/logic.js';
import { tr, translateError } from './core/i18n.js';

const ok = (json, status = 200) => ({ status, json });
/** Error message in the caller's language; the code stays machine-readable. */
const err = (status, code, lang) => ({ status, json: { error: tr(lang, `api.${code}`), code } });
/** Errors raised by the business logic: translate the known ones, keep the rest as-is. */
const fail = (status, message, lang) => ({ status, json: { error: translateError(lang, message) } });

/**
 * @param {import('./core/engine.js').Assistant} a
 * @param {{method:string, path:string, query?:object, body?:any, sessions?:Map}} req
 */
export async function handleApi(a, { method, path, query = {}, body = {}, sessions = new Map(), lang = null }) {
  // the web UI sends ?lang=fr (or accept-language); the chat body can carry it too
  const lg = ['en', 'fr'].includes(lang) ? lang : ['en', 'fr'].includes(body?.lang) ? body.lang : 'en';
  const store = a.store;
  const now = a.now();
  const has = (id) => a.packs.some((p) => p.id === id);
  const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
  try {
    if (method === 'GET' && path === '/api/meta') return ok({ ...a.describe(), time: now.toISOString() });
    if (method === 'GET' && path === '/api/ai') return ok(a.ai ? { enabled: !!a.ai.enabled, name: a.ai.name, stats: a.ai.stats } : { enabled: false });
    if (method === 'POST' && path === '/api/forget') return ok({ forgotten: a.forget(String(body.target || '')) });
    if (method === 'GET' && path === '/api/health') return ok({ status: 'ok' });

    if (method === 'POST' && path === '/api/chat') {
      const msg = String(body.message ?? '').slice(0, 2000);
      if (!msg.trim()) return err(400, 'messageRequired', lg);
      const sid = String(body.sessionId || 'default').slice(0, 64);
      if (!sessions.has(sid)) {
        const fresh = a.newSession();
        if (!fresh.lang) fresh.lang = lg; // start in the language the screen is in
        sessions.set(sid, fresh);
      }
      if (sessions.size > 500) sessions.delete(sessions.keys().next().value);
      const r = await a.handle(msg, sessions.get(sid));
      return ok(r);
    }
    if (method === 'POST' && path === '/api/feedback') {
      const sess = sessions.get(String(body.sessionId || 'default'));
      if (!sess) return err(404, 'unknownSession', lg);
      if (![1, -1].includes(Number(body.rating))) return err(400, 'badRating', lg);
      return ok(a.feedback({ session: sess, turn: Number(body.turn), rating: Number(body.rating) }));
    }
    if (method === 'POST' && path === '/api/teach') {
      if (!body.q || !body.a) return err(400, 'qaRequired', lg);
      const t = a.memory.addTaught(String(body.q), String(body.a), body.lang);
      a.reindex();
      return ok(t, 201);
    }
    if (method === 'GET' && path === '/api/memory') {
      const d = a.memory.data;
      return ok({ summary: a.memory.summary(), taught: d.taught, aliases: d.aliases, facts: d.facts, notes: d.notes, examples: d.examples.slice(-100), negatives: d.negatives.slice(-50), log: d.log.slice(-30) });
    }
    if (method === 'GET' && path === '/api/memory/export') return ok(a.memory.export());
    if (method === 'POST' && path === '/api/memory/import') {
      const summary = a.memory.import(body.data ?? body, { merge: body.merge !== false });
      a.reindex();
      return ok(summary);
    }
    if (method === 'DELETE' && path === '/api/memory') {
      a.memory.clear();
      a.reindex();
      return ok({ cleared: true });
    }
    if (method === 'POST' && path === '/api/faq') {
      if (!body.q || !body.a) return err(400, 'qaRequired', lg);
      a.kb.add({ id: `faq.user.${a.kb.docs.length + 1}`, q: body.q, a: body.a, tags: body.tags || [] });
      return ok({ faqEntries: a.kb.docs.length }, 201);
    }

    if (!has('ecommerce')) return err(404, 'notFound', lg);
    let m;
    if (method === 'GET' && path === '/api/kpis') return ok(L.kpis(store, now));
    if (method === 'GET' && path === '/api/products')
      return ok(L.listProducts(store, { q: query.q, category: query.category, lowOnly: query.low === '1' || query.low === 'true', minPrice: query.minPrice ? num(query.minPrice) : undefined, maxPrice: query.maxPrice ? num(query.maxPrice) : undefined, limit: num(query.limit, 100) }));
    if (method === 'POST' && path === '/api/products') {
      const b = body;
      if (!b.sku || !b.name || !(b.price >= 0)) return err(400, 'productFields', lg);
      if (L.getProduct(store, b.sku)) return err(409, 'skuExists', lg);
      return ok(store.insert('products', { sku: b.sku, name: b.name, nameFr: b.nameFr || b.name, category: b.category || 'General', price: b.price, cost: b.cost ?? 0, stock: b.stock ?? 0, reorderPoint: b.reorderPoint ?? 5, minOrderQty: b.minOrderQty ?? 1, supplierId: b.supplierId ?? null, active: true }), 201);
    }
    if ((m = path.match(/^\/api\/products\/(\d+)$/))) {
      const p = store.get('products', Number(m[1]));
      if (!p) return err(404, 'productNotFound', lg);
      if (method === 'GET') return ok(p);
      if (method === 'PATCH') {
        const allowed = ['name', 'nameFr', 'category', 'price', 'cost', 'reorderPoint', 'minOrderQty', 'supplierId', 'active'];
        const patch = Object.fromEntries(Object.entries(body).filter(([k]) => allowed.includes(k)));
        return ok(store.update('products', p.id, patch));
      }
    }
    if ((m = path.match(/^\/api\/products\/(\d+)\/adjust$/)) && method === 'POST') {
      if (!Number.isInteger(body.delta)) return err(400, 'deltaRequired', lg);
      return ok(L.adjustStock(store, Number(m[1]), body.delta, body.reason || 'api adjustment', now));
    }
    if ((m = path.match(/^\/api\/products\/(\d+)\/forecast$/)) && method === 'GET') {
      if (!store.get('products', Number(m[1]))) return err(404, 'productNotFound', lg);
      const f = L.forecast(store, Number(m[1]), Math.min(90, num(query.days, 14)), now);
      return ok({ ...f, history: f.history.slice(-28) });
    }
    if ((m = path.match(/^\/api\/products\/(\d+)\/recommendations$/)) && method === 'GET') return ok(L.recommend(store, Number(m[1])));

    if (method === 'GET' && path === '/api/orders') {
      let rows = store.col('orders').slice().sort((x, y) => y.createdAt.localeCompare(x.createdAt));
      if (query.status) rows = rows.filter((o) => o.status === query.status);
      return ok(rows.slice(0, num(query.limit, 50)).map((o) => L.describeOrder(store, o)));
    }
    if (method === 'POST' && path === '/api/orders') return ok(L.describeOrder(store, L.createOrder(store, { customerId: body.customerId ?? null, items: body.items }, now)), 201);
    if ((m = path.match(/^\/api\/orders\/(\d+)$/)) && method === 'GET') {
      const o = store.get('orders', Number(m[1]));
      return o ? ok(L.describeOrder(store, o)) : err(404, 'orderNotFound', lg);
    }
    if ((m = path.match(/^\/api\/orders\/(\d+)\/status$/)) && method === 'POST') return ok(L.describeOrder(store, L.setOrderStatus(store, Number(m[1]), body.status, now)));

    if (method === 'GET' && path === '/api/reorder') return ok(L.reorderSuggestions(store, now));
    if (method === 'GET' && path === '/api/purchase-orders') return ok(store.col('purchaseOrders').slice().reverse());
    if (method === 'POST' && path === '/api/purchase-orders') return ok(L.createPurchaseOrder(store, body, now), 201);
    if ((m = path.match(/^\/api\/purchase-orders\/(\d+)\/receive$/)) && method === 'POST') return ok(L.receivePurchaseOrder(store, Number(m[1]), now));

    if (method === 'GET' && path === '/api/analytics/top') return ok(L.topSellers(store, num(query.days, 30), now, num(query.limit, 10)));
    if (method === 'GET' && path === '/api/analytics/revenue') return ok(L.revenueByDay(store, Math.min(120, num(query.days, 30)), now));
    if (method === 'GET' && path === '/api/analytics/dead-stock') return ok(L.deadStock(store, num(query.days, 30), now));
    if (method === 'GET' && path === '/api/analytics/abc') return ok(L.abcClassification(store, num(query.days, 90), now));
    return err(404, 'notFound', lg);
  } catch (e) {
    return fail(400, e.message || tr(lg, 'api.badRequest'), lg);
  }
}
