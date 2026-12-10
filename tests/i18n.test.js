// Bilingual coverage: every visible word exists in both languages, the markup and the
// web app only ask for keys that exist, and the French side really answers in French.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tr, label, money, keys, detectDefaultLang, translateError } from '../src/core/i18n.js';
import { handleApi } from '../src/api.js';
import { PRESETS } from '../src/presets.js';
import { make, ask } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('i18n: both languages carry the same keys, none empty', () => {
  const en = keys('en');
  const fr = keys('fr');
  assert.deepEqual(en.filter((k) => !fr.includes(k)), [], 'keys missing in French');
  assert.deepEqual(fr.filter((k) => !en.includes(k)), [], 'keys only in French');
  for (const lang of ['en', 'fr']) {
    for (const k of keys(lang)) assert.ok(String(tr(lang, k)).trim().length > 0, `${lang}/${k} is empty`);
  }
});

test('i18n: the page and the web app only ask for keys that exist', () => {
  const html = read('web/index.html');
  const app = read('web/app.js');
  const used = new Set();
  for (const m of html.matchAll(/data-i18n(?:-title|-placeholder)?="([^"]+)"/g)) used.add(m[1]);
  for (const m of app.matchAll(/\bt\('([a-z]+\.[A-Za-z]+)'/g)) used.add(m[1]);
  const prefixes = [...app.matchAll(/\bt\(`([a-z]+)\.\$\{[^}]+\}`/g)].map((m) => m[1]); // dynamic: tab.<name>
  assert.ok(used.size > 40, `only ${used.size} keys found, the scan is probably broken`);
  const known = new Set([...keys('en'), ...keys('fr')]);
  for (const k of used) assert.ok(known.has(k), `unknown key ${k}`);
  assert.ok(prefixes.includes('tab'), 'the tabs are built from a key prefix');
  // tabs are built as tab.<name>
  for (const name of ['dashboard', 'inventory', 'orders', 'reorder', 'faq', 'brain', 'ai', 'data']) {
    assert.ok(known.has(`tab.${name}`), `missing tab.${name}`);
  }
});

test('i18n: default language follows the browser, French when unsure', () => {
  assert.equal(detectDefaultLang(['fr-FR', 'fr']), 'fr');
  assert.equal(detectDefaultLang(['en-US', 'en']), 'en');
  assert.equal(detectDefaultLang(['de-DE', 'fr-FR']), 'fr');
  assert.equal(detectDefaultLang(['es-ES']), 'fr');
  assert.equal(detectDefaultLang([]), 'fr');
  assert.equal(detectDefaultLang(undefined), 'fr');
});

test('i18n: data labels and money follow the reader', () => {
  assert.equal(label('fr', 'shipped'), 'expédiée');
  assert.equal(label('en', 'shipped'), 'shipped');
  assert.equal(label('fr', 'critical'), 'critique');
  assert.equal(label('fr', 'unknown-thing'), 'unknown-thing', 'unknown values pass through');
  assert.equal(money(1234, 'MAD', 'en'), '1,234 MAD');
  assert.match(money(1234, 'MAD', 'fr'), /^1\s234 MAD$/u);
  assert.equal(tr('fr', 'app.send'), 'Envoyer');
  assert.equal(tr('fr', 'chat.learned', { q: 'bonjour' }), 'Appris. Essayez : « bonjour »');
});

test('i18n: business errors are translated, unknown ones kept', () => {
  assert.equal(translateError('fr', 'Insufficient stock for Yoga Mat (have 3)'), 'Stock insuffisant pour Yoga Mat (il reste 3)');
  assert.equal(translateError('fr', 'Product 7 not found'), 'Produit 7 introuvable');
  assert.equal(translateError('fr', 'Cannot go from paid to delivered'), 'Impossible de passer de paid à delivered');
  assert.equal(translateError('fr', 'Something odd'), 'Something odd');
  assert.equal(translateError('en', 'Product not found'), 'Product not found');
});

test('api: errors come back in French when asked', async () => {
  const a = make();
  const fr = await handleApi(a, { method: 'GET', path: '/api/nope', lang: 'fr' });
  assert.equal(fr.status, 404);
  assert.equal(fr.json.error, 'Introuvable');
  const en = await handleApi(a, { method: 'GET', path: '/api/nope', lang: 'en' });
  assert.equal(en.json.error, 'Not found');
  const chat = await handleApi(a, { method: 'POST', path: '/api/chat', body: { message: '  ' }, lang: 'fr' });
  assert.equal(chat.json.error, 'le message est obligatoire');
  const bad = await handleApi(a, { method: 'POST', path: '/api/products/3/adjust', body: { delta: -999 }, lang: 'fr' });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /Stock insuffisant/);
});

test('api: a chat session starts in the language the screen is in', async () => {
  const a = make();
  const sessions = new Map();
  const r = await handleApi(a, { method: 'POST', path: '/api/chat', body: { message: 'asdkjh qwe zzz', sessionId: 'fr-1', lang: 'fr' }, sessions, lang: 'fr' });
  assert.equal(r.json.lang, 'fr');
  assert.match(r.json.text, /compris/);
});

test('assistant: French when nothing says otherwise, and every preset speaks both', async () => {
  const a = make();
  const { r } = await ask(a, 'asdkjh qwe zzz');
  assert.equal(r.lang, 'fr');
  assert.equal(r.intent, 'fallback');
  for (const [name, preset] of Object.entries(PRESETS)) {
    assert.ok(preset.label?.en && preset.label?.fr, `${name}: preset label must be bilingual`);
    const bot = make(name);
    for (const lang of ['en', 'fr']) {
      assert.ok(bot.suggestions(lang).length > 0, `${name}: no suggestions in ${lang}`);
    }
    for (const p of preset.packs()) {
      assert.ok(p.name?.en && p.name?.fr, `${name}/${p.id}: pack name must be bilingual`);
      assert.ok(p.suggestions?.en?.length && p.suggestions?.fr?.length, `${name}/${p.id}: suggestions must be bilingual`);
    }
  }
});

test('assistant: data labels inside tables are in the reader language', async () => {
  const a = make();
  const fr = (await ask(a, 'que dois-je réapprovisionner ?')).r;
  assert.ok(fr.table, 'reorder returns a table');
  const urgency = fr.table.columns.indexOf('Urgence');
  assert.ok(urgency > -1, fr.table.columns.join(','));
  const values = fr.table.rows.map((row) => row[urgency]);
  assert.ok(values.every((v) => ['critique', 'élevée', 'normale'].includes(v)), values.join(','));

  const orders = (await ask(a, 'dernières commandes')).r;
  const status = orders.table.columns.indexOf('Statut');
  assert.ok(status > -1);
  assert.ok(orders.table.rows.every((row) => /^(en attente|payée|expédiée|livrée|annulée)$/.test(row[status])), orders.table.rows.map((r) => r[status]).join(','));

  const en = (await ask(a, 'what should I reorder?')).r;
  assert.ok(en.table.rows.some((row) => ['critical', 'high', 'normal'].includes(row[en.table.columns.indexOf('Urgency')])));
});

test('assistant: French money format in replies', async () => {
  const a = make();
  const { r } = await ask(a, 'stock de souris sans fil');
  assert.match(r.text, /Prix [\d\s\u202f]+MAD/);
});

test('assistant: French questions get French answers in every preset', async () => {
  const ENGLISH = /\b(the|which|tell me|cannot|please|product|stock of|there is|you can|not available|sorry|thanks|answer|remember|forget|ticket #)\b/i;
  const QS = {
    shop: ['bonjour', 'aide', 'quels sont vos horaires ?', 'comment retourner un article ?', 'ouvrir un ticket : colis abîmé', 'ticket 1', 'parler à un humain', 'résumé', 'que dois-je réapprovisionner ?', 'prévision souris sans fil sur 30 jours', 'meilleures ventes ce mois', "chiffre d'affaires cette semaine", 'stock dormant', 'analyse abc', "qu'est-ce qui va avec le clavier ?", 'commande 1050', 'dernières commandes', 'prix de la gourde', 'produits à moins de 100', 'combien de souris sans fil avons-nous ?', 'quand je dis "test" réponds "ok"', 'retiens que mon fournisseur est Atlas', 'que sais-tu de moi ?'],
    clinic: ['quels créneaux sont libres demain ?', 'mes rendez-vous', 'acceptez-vous les assurances ?', 'combien coûte une consultation ?'],
    school: ['quels cours ai-je demain ?', 'qui enseigne les bases de données ?', 'prochaines échéances', 'quand sont les examens ?'],
    support: ['quels sont vos horaires ?', 'parler à un humain'],
  };
  for (const [preset, list] of Object.entries(QS)) {
    const bot = make(preset);
    const s = bot.newSession();
    for (const q of list) {
      const r = await bot.handle(q, s);
      assert.equal(r.lang, 'fr', `${preset}: "${q}" answered in ${r.lang}`);
      assert.ok(!ENGLISH.test(String(r.text)), `${preset}: "${q}" -> ${r.text}`);
    }
  }
});
