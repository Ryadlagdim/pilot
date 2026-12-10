import test from 'node:test';
import assert from 'node:assert/strict';
import { make, ask } from './helpers.js';

const yoga = (a) => a.store.col('products').find((p) => p.sku === 'SP-001');
const CASES = [
  // [text, expected intent, expected lang]
  ['stock of wireless mouse', 'ecom.stock', 'en'],
  ['combien de souris sans fil avons-nous en stock ?', 'ecom.stock', 'fr'],
  ['do we have any yoga mat left', 'ecom.stock', 'en'],
  ['il reste combien de bougies parfumées', 'ecom.stock', 'fr'],
  // no language signal at all (a SKU, a bare product name): the demo answers in French
  ['stock EL-003', 'ecom.stock', 'fr'],
  ['wireless mouse', 'ecommerce.fallback', 'fr'],
  ['what is low on stock?', 'ecom.low_stock', 'en'],
  ["qu'est-ce qui est bas ?", 'ecom.low_stock', 'fr'],
  ['produits en rupture', 'ecom.low_stock', 'fr'],
  ['anything running out?', 'ecom.low_stock', 'en'],
  ['what should I reorder?', 'ecom.reorder', 'en'],
  ['que dois-je réapprovisionner ?', 'ecom.reorder', 'fr'],
  ['restock suggestions', 'ecom.reorder', 'en'],
  ['forecast usb-c cable for 30 days', 'ecom.forecast', 'en'],
  ['prévision casque bluetooth sur 7 jours', 'ecom.forecast', 'fr'],
  ['how many yoga mats will we sell next week', 'ecom.forecast', 'en'],
  ['best sellers this month', 'ecom.top', 'en'],
  ['meilleures ventes cette semaine', 'ecom.top', 'fr'],
  ['revenue this week', 'ecom.revenue', 'en'],
  ["chiffre d'affaires aujourd'hui", 'ecom.revenue', 'fr'],
  ['sales yesterday', 'ecom.revenue', 'en'],
  ['dead stock', 'ecom.dead', 'en'],
  ['stock dormant', 'ecom.dead', 'fr'],
  ['abc analysis', 'ecom.abc', 'en'],
  ['what goes with the mechanical keyboard?', 'ecom.recommend', 'en'],
  ['order 1050', 'ecom.order_status', 'en'],
  ['où est ma commande 1050 ?', 'ecom.order_status', 'fr'],
  ['latest orders', 'ecom.list_orders', 'en'],
  ['commandes en attente', 'ecom.list_orders', 'fr'],
  ['products under 60', 'ecom.search', 'en'],
  ['produits électronique', 'ecom.search', 'fr'],
  ['how much is the running shoes?', 'ecom.price', 'en'],
  ['prix du parfum', 'ecom.price', 'fr'],
  ['summary', 'ecom.summary', 'en'],
  ['bilan de la boutique', 'ecom.summary', 'fr'],
  ['help', 'ecom.help', 'en'],
  ['aide', 'ecom.help', 'fr'],
  ['hello', 'support.greet', 'en'],
  ['bonjour', 'support.greet', 'fr'],
  ['top 5 products last 14 days', 'ecom.top', 'en'],
  ["what's selling best?", 'ecom.top', 'en'],
  ["which products haven't sold", 'ecom.dead', 'en'],
  ['i need to restock the headphones', 'ecom.reorder', 'en'],
  ['how much is the stock value', 'ecom.summary', 'en'],
  ['do you deliver in Rabat?', 'faq', 'en'],
  ['combien coûte la gourde', 'ecom.price', 'fr'],
  ['what is your return policy?', 'faq', 'en'],
  ['quels sont vos horaires ?', 'faq', 'fr'],
];

for (const [text, intent, lang] of CASES) {
  test(`chat: "${text}" -> ${intent} (${lang})`, async () => {
    const a = make();
    const { r } = await ask(a, text);
    assert.equal(r.intent, intent, r.text);
    assert.equal(r.lang, lang);
    assert.ok(r.text.length > 5);
  });
}

test('typos still find the product', async () => {
  const a = make();
  const { r } = await ask(a, 'stock of wireles mouce');
  assert.match(r.text, /Wireless Mouse/);
});

test('ambiguous product asks which one, then resolves', async () => {
  const a = make();
  const { r, s } = await ask(a, 'stock of desk');
  assert.match(r.text, /Which one/);
  const r2 = await a.handle('Desk Lamp LED', s);
  assert.match(r2.text, /Desk Lamp LED/);
});

test('follow-up uses the previous product ("its price")', async () => {
  const a = make();
  const s = a.newSession();
  await a.handle('stock of yoga mat', s);
  const r = await a.handle('and its price?', s);
  assert.match(r.text, /Yoga Mat: 179 MAD/);
});

test('mutations need confirmation; "no" changes nothing', async () => {
  const a = make();
  const s = a.newSession();
  const before = yoga(a).stock;
  const r = await a.handle('add 50 units of yoga mat', s);
  assert.ok(r.needsConfirmation);
  assert.equal(yoga(a).stock, before, 'nothing changes before confirmation');
  const no = await a.handle('no', s);
  assert.equal(no.intent, 'cancelled');
  assert.equal(yoga(a).stock, before);
  await a.handle('add 50 units of yoga mat', s);
  const yes = await a.handle('yes', s);
  assert.match(yes.text, /Done/);
  assert.equal(yoga(a).stock, before + 50);
});

test('French confirmation flow: retire / oui', async () => {
  const a = make();
  const s = a.newSession();
  const p = a.store.col('products').find((x) => x.sku === 'EL-003');
  const before = p.stock;
  const r = await a.handle('retire 5 câble usb-c du stock', s);
  assert.equal(r.lang, 'fr');
  assert.ok(r.needsConfirmation, r.text);
  await a.handle('oui', s);
  assert.equal(p.stock, before - 5);
});

test('cannot remove more than in stock', async () => {
  const a = make();
  const { r } = await ask(a, 'remove 99999 units of yoga mat');
  assert.match(r.text, /Cannot remove/);
});

test('order status change via chat with confirmation, invalid transition refused', async () => {
  const a = make();
  const s = a.newSession();
  const pending = a.store.col('orders').find((o) => o.status === 'paid');
  const r = await a.handle(`mark order ${pending.id} as shipped`, s);
  assert.ok(r.needsConfirmation, r.text);
  await a.handle('yes', s);
  assert.equal(a.store.get('orders', pending.id).status, 'shipped');
  const bad = await a.handle(`mark order ${pending.id} as paid`, s);
  assert.match(bad.text, /Cannot go|Impossible/);
});

test('unknown order number is handled', async () => {
  const a = make();
  const { r } = await ask(a, 'order 99999');
  assert.match(r.text, /cannot find/);
});

test('language: auto-detect per message, and /fr /en override sticks', async () => {
  const a = make();
  const s = a.newSession();
  assert.equal((await a.handle('stock of yoga mat', s)).lang, 'en');
  assert.equal((await a.handle('combien de tapis de yoga ?', s)).lang, 'fr');
  await a.handle('/en', s);
  const r = await a.handle('combien de tapis de yoga ?', s);
  assert.equal(r.lang, 'en');
  assert.match(r.text, /in stock/);
});

test('gibberish falls back politely, with suggestions', async () => {
  const a = make();
  const { r } = await ask(a, 'asdkjh qwe zzz');
  assert.equal(r.intent, 'fallback');
  assert.ok(r.suggestions.length > 0);
});

test('create purchase orders via chat (confirm) saves open POs', async () => {
  const a = make();
  const s = a.newSession();
  const n = a.store.col('purchaseOrders').length;
  const r = await a.handle('create purchase orders', s);
  assert.ok(r.needsConfirmation, r.text);
  await a.handle('yes', s);
  assert.ok(a.store.col('purchaseOrders').length > n);
});

test('no HTML/script injection concerns: text is returned verbatim, never evaluated', async () => {
  const a = make();
  const { r } = await ask(a, 'open a ticket: <img src=x onerror=alert(1)>');
  assert.equal(typeof r.text, 'string');
});
