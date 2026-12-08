// The assistant engine. Domain-agnostic: it only knows about "packs" (intents + data).
import { norm, tokenize, detectLang } from './text.js';
import { KnowledgeBase } from './kb.js';
import { Store } from './store.js';

const YES = /^(oui|ouais|yes|yep|yeah|ok|okay|d'accord|confirme|confirm|go|vas-y|vas y|sure|bien sur)\b/;
const NO = /^(non|no|nope|annule|annuler|cancel|stop|laisse tomber|never mind|nevermind)\b/;

export class Assistant {
  /**
   * @param {object} opts
   * @param {object} opts.config   business config (name, lang, packs, faq, intents, vars)
   * @param {object[]} opts.packs  pack objects
   * @param {Store} [opts.store]
   * @param {() => Date} [opts.clock]
   * @param {object} [opts.llm]    optional LLM fallback ({ask(ctx)})
   */
  constructor({ config = {}, packs = [], store = new Store(), clock = () => new Date(), llm = null } = {}) {
    this.config = { lang: 'auto', name: 'Pilot', vars: {}, ...config };
    this.packs = packs;
    this.store = store;
    this.clock = clock;
    this.llm = llm;
    this.intents = [];
    this.kb = new KnowledgeBase();
    for (const p of packs) {
      for (const it of p.intents || []) this.intents.push({ priority: 0, ...it, pack: p.id });
      for (const e of p.faq || []) this.kb.add(e);
      if (p.init) p.init(this);
    }
    for (const e of this.config.faq || []) this.kb.add(e);
    for (const c of this.config.intents || []) this.intents.push(customIntent(c));
    this.byId = new Map(this.intents.map((i) => [i.id, i]));
  }

  newSession() {
    return { lang: this.config.lang === 'auto' ? null : this.config.lang, locked: false, last: {}, pending: null, history: [] };
  }

  now() {
    return this.clock();
  }

  makeCtx(text, session) {
    const lang = session.lang || 'en';
    const ctx = {
      text,
      norm: norm(text),
      tokens: tokenize(text),
      lang,
      session,
      store: this.store,
      assistant: this,
      config: this.config,
      now: this.now(),
      L: (en, fr) => (lang === 'fr' ? fr ?? en : en),
      pick: (v) => (v && typeof v === 'object' ? v[lang] ?? v.en ?? v.fr ?? '' : v ?? ''),
      reply: (textOut, extra = {}) => ({ text: textOut, ...extra }),
    };
    return ctx;
  }

  /** Main entry. Returns {text, lang, intent, table?, suggestions?, data?, confidence} */
  async handle(text, session = this.newSession()) {
    const raw = String(text ?? '').trim();
    const n = norm(raw);
    if (!raw) return { text: '', lang: session.lang || 'en', intent: 'empty' };

    // Language switching
    const sw = n.match(/^\/?(fr|en)$/) || n.match(/^(?:parle|speak|switch to|passe en|en)\s+(francais|french|english|anglais)\b/);
    if (sw) {
      const l = /^(fr|francais|french)$/.test(sw[1]) ? 'fr' : 'en';
      session.lang = l;
      session.locked = true;
      return { text: l === 'fr' ? 'Parfait, je réponds en français.' : 'Sure, I will answer in English.', lang: l, intent: 'lang', suggestions: this.suggestions(l) };
    }
    if (!session.locked) {
      const d = detectLang(raw);
      if (d) session.lang = d;
    }
    if (!session.lang) session.lang = 'en';

    const ctx = this.makeCtx(raw, session);
    const out = await this.route(ctx);
    out.lang = session.lang;
    out.suggestions = out.suggestions || [];
    session.history.push({ u: raw, a: out.text, intent: out.intent });
    if (session.history.length > 20) session.history.shift();
    return out;
  }

  async route(ctx) {
    const { session, norm: n } = ctx;

    if (session.pending) {
      const p = session.pending;
      if (YES.test(n)) {
        session.pending = null;
        const r = await p.run(ctx);
        return { intent: p.intent, ...r };
      }
      if (NO.test(n)) {
        session.pending = null;
        return { intent: 'cancelled', text: ctx.L('Okay, cancelled. Nothing was changed.', "D'accord, annulé. Rien n'a été modifié.") };
      }
      session.pending = null; // user moved on
    }

    // Score intents
    const scored = [];
    for (const it of this.intents) {
      let s = 0;
      for (const [re, w] of it.patterns) if (re.test(n)) s += w;
      if (s > 0) scored.push({ it, s: s + it.priority * 0.01 });
    }
    scored.sort((a, b) => b.s - a.s);

    const kbHit = this.kbAnswer(ctx);
    const top = scored[0];

    // A very specific FAQ beats a weak intent match
    if (kbHit && kbHit.strong && (!top || top.s < 3)) return kbHit.reply;

    for (const { it, s } of scored) {
      if (s < 2) break;
      const r = await it.handler(ctx);
      if (r) {
        if (r.confirm) {
          session.pending = { intent: it.id, run: r.confirm.run };
          return {
            intent: it.id,
            text: `${r.confirm.summary}\n${ctx.L('Confirm? (yes / no)', 'Confirmer ? (oui / non)')}`,
            suggestions: [ctx.L('yes', 'oui'), ctx.L('no', 'non')],
            needsConfirmation: true,
          };
        }
        return { intent: it.id, confidence: Math.min(1, s / 5), ...r };
      }
    }

    if (kbHit) return kbHit.reply;

    for (const p of this.packs) {
      if (!p.fallback) continue;
      const r = await p.fallback(ctx);
      if (r) return { intent: `${p.id}.fallback`, ...r };
    }

    if (this.llm) {
      try {
        const r = await this.llm.ask(ctx, this);
        if (r) return { intent: 'llm', ...r };
      } catch (e) {
        /* fall through to the default message */
      }
    }

    return {
      intent: 'fallback',
      text: ctx.L(
        "I did not understand that. Try one of the suggestions, or ask me something like \"help\".",
        'Je n\'ai pas compris. Essayez une des suggestions, ou demandez-moi « aide ».'
      ),
      suggestions: this.suggestions(ctx.lang),
    };
  }

  kbAnswer(ctx) {
    const hits = this.kb.search(ctx.text, 2);
    const h = hits[0];
    if (!h || h.coverage < 0.5) return null;
    const strong = h.score >= 3.2 && h.coverage >= 0.6;
    if (!strong && h.score < 1.6) return null;
    const answer = KnowledgeBase.text(h.entry.a, ctx.lang);
    const text = this.fill(answer, ctx);
    return { strong, reply: { intent: 'faq', text, confidence: Math.min(1, h.score / 6), source: h.entry.id || null } };
  }

  /** {business}, {hours}... from config.vars */
  fill(str, ctx) {
    const vars = { business: this.config.name, ...(this.config.vars || {}) };
    return String(str).replace(/\{(\w+)\}/g, (m, k) => {
      const v = vars[k];
      if (v === undefined) return m;
      return typeof v === 'object' ? ctx.pick(v) : v;
    });
  }

  suggestions(lang = 'en') {
    const out = [];
    for (const p of this.packs) for (const s of p.suggestions?.[lang] || []) out.push(s);
    return out.slice(0, 6);
  }

  describe() {
    return {
      name: this.config.name,
      packs: this.packs.map((p) => ({ id: p.id, name: p.name })),
      intents: this.intents.map((i) => ({ id: i.id, pack: i.pack })),
      faqEntries: this.kb.docs.length,
    };
  }
}

function customIntent(c) {
  const pats = (c.patterns || []).map((p) => [new RegExp(norm(p), 'i'), 3]);
  return {
    id: c.id || `custom_${Math.random().toString(36).slice(2, 7)}`,
    pack: 'custom',
    priority: c.priority ?? 5,
    patterns: pats,
    handler: async (ctx) => ({ text: ctx.assistant.fill(ctx.pick(c.reply), ctx), suggestions: c.suggestions?.[ctx.lang] }),
  };
}
