// Optional LLM fallback. OFF by default. Works with any OpenAI-compatible endpoint
// (Ollama, LM Studio, vLLM, OpenAI...). The model never writes data: it can only call
// read-only intents and the knowledge base, then phrase the answer.
export function createLLM({ baseUrl, model, apiKey = '', fetchImpl = globalThis.fetch, maxSteps = 4 } = {}) {
  if (!baseUrl || !model) throw new Error('createLLM needs baseUrl and model');
  const url = baseUrl.replace(/\/$/, '') + '/chat/completions';

  async function call(messages, tools) {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, messages, tools, tool_choice: 'auto', temperature: 0.2 }),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    return (await res.json()).choices?.[0]?.message;
  }

  return {
    async ask(ctx, assistant) {
      const readOnly = assistant.intents.filter((i) => !/(adjust|set_status|create_po|book|cancel)/.test(i.id));
      const tools = [
        {
          type: 'function',
          function: {
            name: 'run_intent',
            description: 'Run a read-only business query and get its answer. Pass the user question as text.',
            parameters: { type: 'object', properties: { intent: { type: 'string', enum: readOnly.map((i) => i.id) }, text: { type: 'string' } }, required: ['intent', 'text'] },
          },
        },
        {
          type: 'function',
          function: {
            name: 'search_knowledge',
            description: 'Search the business FAQ / knowledge base.',
            parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
          },
        },
      ];
      const messages = [
        { role: 'system', content: `You are the assistant of ${assistant.config.name}. Answer in ${ctx.lang === 'fr' ? 'French' : 'English'}. Use tools for facts; never invent numbers, prices or policies. If tools do not help, say you do not know. Keep answers short.` },
        { role: 'user', content: ctx.text },
      ];
      for (let step = 0; step < maxSteps; step++) {
        const msg = await call(messages, tools);
        if (!msg) return null;
        if (!msg.tool_calls?.length) return msg.content ? { text: msg.content, via: 'llm' } : null;
        messages.push(msg);
        for (const tc of msg.tool_calls) {
          let out;
          try {
            const args = JSON.parse(tc.function.arguments || '{}');
            if (tc.function.name === 'run_intent') {
              const it = assistant.byId.get(args.intent);
              const sub = { ...ctx, text: args.text || ctx.text, norm: (await import('./text.js')).norm(args.text || ctx.text), tokens: (await import('./text.js')).tokenize(args.text || ctx.text) };
              const r = it && !/(adjust|set_status|create_po|book|cancel)/.test(it.id) ? await it.handler(sub) : null;
              out = r && !r.confirm ? { text: r.text, table: r.table } : { error: 'not available' };
            } else if (tc.function.name === 'search_knowledge') {
              out = assistant.kb.search(args.query, 3).map((h) => ({ q: h.entry.q, a: h.entry.a }));
            } else out = { error: 'unknown tool' };
          } catch (e) {
            out = { error: String(e.message || e) };
          }
          messages.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(out) });
        }
      }
      return null;
    },
  };
}
