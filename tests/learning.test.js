import test from 'node:test';
import assert from 'node:assert/strict';
import { make, ask } from './helpers.js';
import { Memory } from '../src/core/memory.js';
import { createAssistant } from '../src/index.js';

const say = async (a, s, t) => a.handle(t, s);

test('teach mode: "when I say X answer Y" works in EN and FR, case/punctuation tolerant', async () => {
  const a = make();
  const s = a.newSession();
  assert.equal((await say(a, s, 'ping')).intent, 'fallback');
  assert.equal((await say(a, s, 'when I say "ping" answer "pong"')).intent, 'meta.taught');
  const r = await say(a, s, 'PING!!');
  assert.equal(r.text, 'pong');
  await say(a, s, 'quand je dis "wesh" réponds "salam ya sahbi"');
  assert.equal((await say(a, s, 'wesh')).text, 'salam ya sahbi');
  // unrelated greeting must not be hijacked by a taught slang word
  assert.notEqual((await say(a, s, 'hello')).text, 'salam ya sahbi');
});

test('teach mode: "when I say X do Y" makes X an alias that keeps entities', async () => {
  const a = make();
  const s = a.newSession();
  await say(a, s, 'when I say "dead things" do "show dead stock"');
  const r = await say(a, s, 'dead things');
  assert.equal(r.intent, 'ecom.dead');
  const mem = a.memory.export();
  assert.equal(mem.aliases.length, 1);
  assert.ok(mem.examples.some((e) => e.intent === 'ecom.dead'));
});

test('correction: "that is wrong, it should be ..." teaches the last question', async () => {
  const a = make();
  const s = a.newSession();
  const first = await say(a, s, 'who is the ceo');
  assert.notEqual(first.intent, 'taught');
  const fix = await say(a, s, "that's wrong, it should be Ryad is the CEO");
  assert.equal(fix.intent, 'meta.taught');
  assert.match((await say(a, s, 'who is the ceo')).text, /Ryad is the CEO/);
});

test('correction: "no, I meant ..." relabels the phrasing and answers the corrected request', async () => {
  const a = make();
  const s = a.newSession();
  const wrong = await say(a, s, 'whats my stuff status');
  const fix = await say(a, s, 'no, I meant what is low on stock');
  assert.equal(fix.intent, 'ecom.low_stock');
  assert.ok(fix.learned);
  const again = await say(a, a.newSession(), 'whats my stuff status');
  assert.equal(again.intent, 'ecom.low_stock', `before: ${wrong.intent}`);
});

test('thumbs up reinforces: the phrasing becomes a learned example', async () => {
  const a = make();
  const s = a.newSession();
  const r = await say(a, s, 'how are sales doing');
  assert.equal(r.intent, 'ecom.revenue');
  const before = a.memory.summary().examples;
  const f = a.feedback({ session: s, turn: r.turn, rating: 1 });
  assert.equal(f.intent, 'meta.thanks');
  assert.equal(a.memory.summary().examples, before + 1);
  assert.equal(a.memory.data.stats.up, 1);
});

test('thumbs down vetoes that intent for that phrasing and offers alternatives', async () => {
  const a = make();
  const s = a.newSession();
  const r = await say(a, s, 'what are my best sellers');
  assert.equal(r.intent, 'ecom.top');
  const f = a.feedback({ session: s, turn: r.turn, rating: -1 });
  assert.equal(f.intent, 'meta.sorry');
  assert.equal(a.memory.summary().negatives, 1);
  const again = await say(a, a.newSession(), 'what are my best sellers');
  assert.notEqual(again.intent, 'ecom.top');
});

test('unsure -> asks which one it meant, and learns from the pick', async () => {
  const a = make();
  const s = a.newSession();
  const r = await say(a, s, 'daily briefing');
  assert.equal(r.intent, 'clarify');
  assert.ok(r.suggestions.length >= 2);
  const pick = await say(a, s, r.suggestions[0]);
  assert.ok(pick.learned);
  assert.equal(a.memory.data.stats.clarified, 1);
  const again = await say(a, a.newSession(), 'daily briefing');
  assert.notEqual(again.intent, 'clarify');
  assert.equal(again.intent, pick.intent);
});

test('unknown input never invents an answer', async () => {
  const a = make();
  for (const t of ['blorp the frobnicator', 'what is the weather in paris', 'asdf qwer zxcv']) {
    const r = await say(a, a.newSession(), t);
    assert.ok(['fallback', 'clarify'].includes(r.intent), `${t} -> ${r.intent}`);
  }
});

test('typos are fixed before routing (EN + FR)', async () => {
  const a = make();
  for (const [t, intent] of [['whats runing low', 'ecom.low_stock'], ['stok de souris sans fil', 'ecom.stock'], ['revnue today', 'ecom.revenue'], ['forcast usb-c cable', 'ecom.forecast'], ['heyyyy', 'support.greet']]) {
    assert.equal((await say(a, a.newSession(), t)).intent, intent, t);
  }
});

test('facts and preferences: remembered, recalled, forgotten; language preference reaches new sessions', async () => {
  const a = make();
  const s = a.newSession();
  await say(a, s, 'my name is Ryad');
  assert.match((await say(a, s, 'what is my name')).text, /Ryad/);
  assert.match((await say(a, s, 'hello')).text, /Ryad/);
  await say(a, s, 'remember that my favorite supplier is Atlas');
  assert.match((await say(a, s, 'what is my favorite supplier')).text, /Atlas/);
  assert.match((await say(a, s, 'what do you remember about me')).text, /Ryad/);
  await say(a, s, 'forget my name');
  assert.equal(a.memory.fact('name'), null);
  await say(a, s, 'always answer in French');
  const s2 = a.newSession();
  assert.equal(s2.lang, 'fr');
  assert.equal(s2.locked, true);
});

test('memory persists across assistants: onChange, export, import (merge and replace), clear', async () => {
  let saved = null;
  const a = createAssistant('shop', { memory: new Memory(null, (d) => (saved = JSON.parse(JSON.stringify(d)))) });
  const s = a.newSession();
  await say(a, s, 'when I say "ping" answer "pong"');
  await say(a, s, 'my name is Sam');
  assert.ok(saved && saved.taught.length === 1, 'onChange fired');
  // a fresh assistant restored from what was saved
  const b = createAssistant('shop', { memory: new Memory(saved) });
  assert.equal((await say(b, b.newSession(), 'ping')).text, 'pong');
  // export / import
  const exp = a.memory.export();
  const c = createAssistant('shop');
  c.memory.import(exp);
  c.reindex();
  assert.equal((await say(c, c.newSession(), 'ping')).text, 'pong');
  assert.throws(() => c.memory.import({ nope: 1 }), /not a Pilot memory export/);
  c.memory.import(exp); // merging twice must not duplicate
  assert.equal(c.memory.data.taught.length, 1);
  // forget everything asks first
  const s3 = c.newSession();
  const ask1 = await say(c, s3, 'forget everything');
  assert.ok(ask1.needsConfirmation);
  await say(c, s3, 'yes');
  assert.equal(c.memory.summary().taught, 0);
  assert.equal((await say(c, c.newSession(), 'ping')).intent, 'fallback');
});

test('learning never touches business data', async () => {
  const a = make();
  const before = JSON.stringify(a.store.data);
  const s = a.newSession();
  await say(a, s, 'when I say "x1" answer "y1"');
  await say(a, s, 'my name is Sam');
  a.feedback({ session: s, turn: (await say(a, s, 'how are sales doing')).turn, rating: 1 });
  assert.equal(JSON.stringify(a.store.data), before);
});

test('teach and correction work on other packs too (clinic, FR)', async () => {
  const a = make('clinic');
  const s = a.newSession();
  await say(a, s, 'quand je dis "docteur ou pas" réponds "Le docteur est là du lundi au vendredi."');
  assert.match((await say(a, s, 'docteur ou pas')).text, /lundi au vendredi/);
});
