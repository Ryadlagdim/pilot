import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLang, norm, period, tokenSim } from '../src/core/text.js';
import { KnowledgeBase } from '../src/core/kb.js';
import { parseDate, parseTime } from '../src/core/when.js';
import { createLLM } from '../src/core/llm.js';
import { make, NOW } from './helpers.js';

test('norm strips accents and detectLang works', () => {
  assert.equal(norm('Réapprovisionner  À  l’heure'), "reapprovisionner a l'heure");
  assert.equal(detectLang('combien de stock avons-nous ?'), 'fr');
  assert.equal(detectLang('how many do we have'), 'en');
  assert.equal(detectLang('1234'), null);
});

test('period parsing', () => {
  assert.equal(period('revenue this week').days, 7);
  assert.equal(period('sur 45 jours').days, 45);
  assert.equal(period('ce mois').days, 30);
  assert.equal(period('last 2 weeks').days, 14);
});

test('fuzzy token similarity', () => {
  assert.ok(tokenSim('wireles', 'wireless') > 0.8);
  assert.equal(tokenSim('cat', 'car'), 0);
});

test('when parsing', () => {
  assert.equal(parseDate('tomorrow', NOW), '2026-12-09');
  assert.equal(parseDate('demain', NOW), '2026-12-09');
  assert.equal(parseDate('lundi', NOW), '2026-12-14');
  assert.equal(parseDate('12/12', NOW), '2026-12-12');
  assert.equal(parseTime('à 14h30'), '14:30');
  assert.equal(parseTime('at 3pm'), '15:00');
  assert.equal(parseTime('10:00'), '10:00');
});

test('knowledge base ranks the relevant entry first and ignores irrelevant queries', () => {
  const kb = new KnowledgeBase([
    { q: 'How to reset my password?', a: 'Use the reset link.' },
    { q: 'Where is the warehouse?', a: 'In Casablanca.' },
  ]);
  assert.equal(kb.search('password reset')[0].entry.a, 'Use the reset link.');
  assert.equal(kb.search('zzzz qqqq').length, 0);
});

test('LLM layer: called only on unknown input, can use read-only tools, never mutating ones', async () => {
  const calls = [];
  const fake = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    const last = body.messages.at(-1);
    if (last.role === 'user') {
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'run_intent', arguments: JSON.stringify({ intent: 'ecom.summary', text: 'summary' }) } }] } }] }));
    }
    return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Business is going well: ' + last.content.slice(0, 20) } }] }));
  };
  const llm = createLLM({ baseUrl: 'http://llm.local/v1', model: 'm', fetchImpl: fake });
  const a = make('shop', { llm });
  const s = a.newSession();
  const known = await a.handle('stock of yoga mat', s);
  assert.equal(known.intent, 'ecom.stock');
  assert.equal(calls.length, 0, 'LLM must not be called for known intents');
  const r = await a.handle('explain the history of the roman empire to me', s);
  assert.equal(r.intent, 'llm');
  assert.match(r.text, /Business is going well/);
  const tools = calls[0].tools[0].function.parameters.properties.intent.enum;
  assert.ok(!tools.includes('ecom.adjust') && !tools.includes('ecom.set_status') && !tools.includes('ecom.create_po'));
});

test('LLM failure degrades to the normal fallback', async () => {
  const llm = createLLM({ baseUrl: 'http://x/v1', model: 'm', fetchImpl: async () => new Response('boom', { status: 500 }) });
  const a = make('shop', { llm });
  const { r } = await (async () => ({ r: await a.handle('qwerty asdf zxcv', a.newSession()) }))();
  assert.equal(r.intent, 'fallback');
});
