import test from 'node:test';
import assert from 'node:assert/strict';
import { make } from './helpers.js';
import { createLocalAI, numbersIn, ollamaGenerate, localAIFromEnv } from '../src/index.js';

const ask = (a, t) => a.handle(t, a.newSession());

test('model is not called when the rules already understand the message', async () => {
  let calls = 0;
  const ai = createLocalAI({ generate: async () => { calls++; return '1'; } });
  const a = make('shop', { ai });
  const r = await ask(a, 'stock of yoga mat');
  assert.equal(r.intent, 'ecom.stock');
  assert.equal(calls, 0);
});

test('model picks the request, the answer still comes from the real tools', async () => {
  let prompt = '';
  const ai = createLocalAI({
    generate: async (messages) => {
      prompt = messages.map((m) => m.content).join('\n');
      const lines = messages[1].content.split('\n');
      const n = lines.find((l) => /reorder|restock/i.test(l)).split('.')[0];
      return n; // the model answers with the option number for the reorder option
    },
  });
  const a = make('shop', { ai });
  const r = await ask(a, 'do I need to order more stuff');
  assert.equal(r.via, 'local-model');
  assert.match(r.intent, /reorder/);
  assert.ok(r.text.length > 10);
  assert.ok(!/ecom\.adjust|create_po/.test(prompt), 'mutating intents are never offered to the model');
});

test('model output that is not a valid option is ignored', async () => {
  for (const out of ['', 'I think you want stock', '0', '999']) {
    const a = make('shop', { ai: createLocalAI({ generate: async () => out }) });
    const r = await ask(a, 'do I need to order more stuff');
    assert.ok(['fallback', 'clarify'].includes(r.intent), `${out} -> ${r.intent}`);
  }
});

test('model failure degrades to the normal fallback', async () => {
  const ai = createLocalAI({ generate: async () => { throw new Error('boom'); } });
  const a = make('shop', { ai });
  const r = await ask(a, 'do I need to order more stuff');
  assert.ok(['fallback', 'clarify'].includes(r.intent));
  assert.equal(ai.stats.errors > 0, true);
});

test('grounded answers: only from the FAQ text; invented numbers are dropped', async () => {
  const good = createLocalAI({ generate: async (m) => (m[0].content.includes('ONLY the context') ? 'Delivery takes 2 to 4 business days in Morocco.' : '0') });
  const a = make('shop', { ai: good });
  const r = await ask(a, 'how soon will a courier knock on my door after I checkout');
  if (r.intent === 'ai.answer') {
    assert.equal(r.grounded, true);
    assert.match(r.text, /2 to 4/);
  }
  const bad = createLocalAI({ generate: async (m) => (m[0].content.includes('ONLY the context') ? 'Delivery takes 9 days.' : '0') });
  const b = make('shop', { ai: bad });
  const r2 = await ask(b, 'how soon will a courier knock on my door after I checkout');
  assert.notEqual(r2.intent, 'ai.answer');
});

test('data questions never reach free-text generation', async () => {
  const seen = [];
  const ai = createLocalAI({ generate: async (m) => { seen.push(m[0].content); return m[0].content.includes('ONLY the context') ? 'We have 500 units.' : '0'; } });
  const a = make('shop', { ai });
  const r = await ask(a, 'zorp how many gizmos might the warehouse hold');
  assert.notEqual(r.intent, 'ai.answer');
  assert.ok(!seen.some((s) => s.includes('ONLY the context')));
});

test('numbersIn normalises thousands separators', () => {
  assert.deepEqual(numbersIn('1,200 MAD in 3 days, 4.5%'), ['1200', '3', '4.5']);
});

test('Ollama connector speaks the native API; env config builds it', async () => {
  let req;
  const fake = async (url, init) => {
    req = { url, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ message: { content: '3' } }));
  };
  const gen = ollamaGenerate({ model: 'qwen2.5:0.5b', fetchImpl: fake });
  assert.equal(await gen([{ role: 'user', content: 'x' }], { maxTokens: 5 }), '3');
  assert.equal(req.url, 'http://localhost:11434/api/chat');
  assert.equal(req.body.stream, false);
  assert.equal(req.body.options.num_predict, 5);
  assert.equal(localAIFromEnv({}), null);
  assert.equal(localAIFromEnv({ LOCAL_MODEL: 'ollama:llama3.2:1b' }, fake).name, 'ollama/llama3.2:1b');
  assert.throws(() => localAIFromEnv({ LOCAL_MODEL: 'wat' }), /Unknown LOCAL_MODEL/);
});
