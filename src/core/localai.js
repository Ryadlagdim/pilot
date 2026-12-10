// Optional LOCAL language model (nothing is sent to a cloud). The rule engine stays the fast path;
// the model is only asked when the rules could not understand the message, and it never writes
// numbers itself:
//   1. UNDERSTAND: it picks which known request the user meant (a number from a list). Pilot then
//      runs that request on the real data, so stock/order/price/sales answers always come from the
//      business tools.
//   2. EXPLAIN: for non-data questions it may answer in plain words, but only from the FAQ/knowledge
//      base text we hand it. Any number it writes must appear in that text, otherwise the answer is dropped.
import { norm, tokenize } from './text.js';
import { KnowledgeBase } from './kb.js';

const NEVER_BY_MODEL = /(adjust|set_status|create_po|book|cancel|new_ticket|human|help)/;
const DATA_Q = /\b(stock|inventaire|inventory|price|prix|cost|cout|order|orders|commandes?|revenue|sales|ventes?|chiffre|forecast|prevision|reorder|supplier|fournisseurs?|how many|combien|products?|produits?|quantity|quantite|margin|marge)\b/;

/** Pull every number out of a string, as comparable strings ("1,200" -> "1200"). */
export const numbersIn = (s) => (String(s).match(/\d[\d.,]*/g) || []).map((x) => x.replace(/[.,]+$/, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));

/**
 * @param {object} o
 * @param {(messages:{role:string,content:string}[], opts?:{maxTokens?:number}) => Promise<string>} o.generate
 * @param {string} [o.name]
 */
export function createLocalAI({ generate, name = 'local-model', maxRouteTokens = 6, maxAnswerTokens = 120, enabled = true } = {}) {
  if (typeof generate !== 'function') throw new Error('createLocalAI needs a generate(messages) function');
  const ai = {
    name,
    enabled,
    stats: { calls: 0, routed: 0, answered: 0, dropped: 0, errors: 0 },
    generate,

    async assist(ctx, assistant, cands) {
      if (!ai.enabled) return null;
      const routed = await ai.route(ctx, assistant, cands);
      if (routed) return routed;
      return ai.answer(ctx, assistant);
    },

    /** Understand: which known (read-only) request is this? Run it on real data. */
    async route(ctx, assistant, cands) {
      // A 0.4B model is a poor classifier over dozens of options (it tends to pick option 1). So it only chooses
      // among the few intents the similarity engine already finds plausible, and it can say "none".
      const loose = (assistant.nlu?.rank?.(ctx.text) || []).filter((x) => x.sim > 0.05).map((x) => x.intent);
      const pool = [...new Set([...(Array.isArray(cands) ? cands.filter((c) => c.s > 0.5).map((c) => c.it.id) : []), ...loose])].slice(0, 5);
      // labels in the reader's language, so a French message matches French examples
      const options = pool.filter((id) => !NEVER_BY_MODEL.test(id) && assistant.label(id, ctx.lang)).map((id) => ({ id, label: assistant.label(id, ctx.lang) }));
      if (!options.length) return null;
      const messages = [
        { role: 'system', content: 'You match a customer message to one request type. Reply with ONLY the number of the best matching option, or 0 if none match. The message may be in French or English.' },
        { role: 'user', content: `Options:\n${options.map((o, i) => `${i + 1}. ${o.label}`).join('\n')}\n\nMessage: "${ctx.raw.slice(0, 300)}"\nNumber:` },
      ];
      let out;
      try {
        ai.stats.calls++;
        out = await generate(messages, { maxTokens: maxRouteTokens });
      } catch (e) {
        ai.stats.errors++;
        return null;
      }
      const m = String(out).match(/\d+/);
      const k = m ? Number(m[0]) : 0;
      if (!k || k > options.length) return null;
      const it = assistant.byId.get(options[k - 1].id);
      const r = it && (await it.handler(ctx));
      if (!r || r.confirm) return null;
      ai.stats.routed++;
      return { intent: it.id, via: 'local-model', confidence: 0.5, aiPick: options[k - 1].label, ...r, text: `(${ctx.lang === 'fr' ? 'Je pense que vous demandez' : 'My guess is you are asking'}: ${options[k - 1].label})\n${r.text}` };
    },

    /** Explain: plain-language answer from the knowledge base only. Never for stock/order/price questions. */
    async answer(ctx, assistant) {
      const n = norm(ctx.raw);
      if (DATA_Q.test(n) || assistant.mentionsEntity?.(ctx.raw)) return null; // data questions must use the tools
      const hits = assistant.kb.search(ctx.text, 3).filter((h) => h.score > 0.8);
      if (!hits.length) return null;
      const context = hits.map((h) => `Q: ${KnowledgeBase.text(h.entry.q, ctx.lang)}\nA: ${assistant.fill(KnowledgeBase.text(h.entry.a, ctx.lang), ctx)}`).join('\n\n');
      const messages = [
        { role: 'system', content: `You are the assistant of ${assistant.config.name}. Answer in ${ctx.lang === 'fr' ? 'French' : 'English'} in at most two short sentences, using ONLY the context. If the context does not contain the answer, reply exactly: UNKNOWN. Never invent numbers, prices, times or policies.` },
        { role: 'user', content: `Context:\n${context}\n\nQuestion: ${ctx.raw.slice(0, 300)}` },
      ];
      let out;
      try {
        ai.stats.calls++;
        out = String(await generate(messages, { maxTokens: maxAnswerTokens })).trim();
      } catch (e) {
        ai.stats.errors++;
        return null;
      }
      if (!out || /UNKNOWN/i.test(out)) return null;
      const allowed = new Set(numbersIn(context));
      if (numbersIn(out).some((x) => !allowed.has(x))) {
        ai.stats.dropped++; // a number that is not in the source text: do not show it
        return null;
      }
      ai.stats.answered++;
      return { intent: 'ai.answer', via: 'local-model', confidence: 0.4, grounded: true, sources: hits.map((h) => h.entry.id).filter(Boolean), text: out };
    },
  };
  return ai;
}

/** Ollama native API (http://localhost:11434). Works from Node/Docker. */
export function ollamaGenerate({ baseUrl = 'http://localhost:11434', model = 'qwen2.5:0.5b', fetchImpl = globalThis.fetch } = {}) {
  return async (messages, { maxTokens = 64 } = {}) => {
    const res = await fetchImpl(baseUrl.replace(/\/$/, '') + '/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false, options: { temperature: 0, num_predict: maxTokens } }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    return (await res.json()).message?.content ?? '';
  };
}

/** Any OpenAI-compatible local server: llama.cpp `llama-server`, LM Studio, vLLM... */
export function openaiCompatGenerate({ baseUrl, model = 'local', apiKey = '', fetchImpl = globalThis.fetch } = {}) {
  return async (messages, { maxTokens = 64 } = {}) => {
    const res = await fetchImpl(baseUrl.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, messages, temperature: 0, max_tokens: maxTokens }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()).choices?.[0]?.message?.content ?? '';
  };
}

/** Build from env: LOCAL_MODEL=ollama:qwen2.5:0.5b  or  LOCAL_MODEL=llamacpp   (+ LOCAL_MODEL_URL) */
export function localAIFromEnv(env = process.env, fetchImpl = globalThis.fetch) {
  const spec = env.LOCAL_MODEL;
  if (!spec) return null;
  const [kind, ...rest] = spec.split(':');
  if (kind === 'ollama') {
    const model = rest.join(':') || 'qwen2.5:0.5b';
    return createLocalAI({ name: `ollama/${model}`, generate: ollamaGenerate({ baseUrl: env.LOCAL_MODEL_URL || 'http://localhost:11434', model, fetchImpl }) });
  }
  if (kind === 'llamacpp' || kind === 'openai') {
    return createLocalAI({ name: 'llama.cpp', generate: openaiCompatGenerate({ baseUrl: env.LOCAL_MODEL_URL || 'http://localhost:8080/v1', model: rest.join(':') || 'local', fetchImpl }) });
  }
  throw new Error(`Unknown LOCAL_MODEL "${spec}". Use ollama:<model> or llamacpp`);
}
