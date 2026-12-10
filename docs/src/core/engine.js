// The assistant engine. Domain-agnostic: it only knows about "packs" (intents + data).
import { norm, tokenize, detectLang, STOP, FR_WORDS, EN_WORDS } from './text.js';
import { KnowledgeBase } from './kb.js';
import { Store } from './store.js';
import { Nlu, Speller, CONCEPT_WORDS } from './nlu.js';
import { Memory } from './memory.js';
import { handleMeta } from './learning.js';

// everyday words the typo fixer must never touch
const COMMON = 'chez cette cela celui comme plus moins tout tous toute toutes faire fait faut mais donc alors aussi encore deja jamais toujours rien very more most some many much than then them they this that these those here there when where while with from into over under just only also still even ever never about after again against because before between both each other such what whom whose would could should shall might must have having been being were was been will your yours their theirs ours mine'.split(' ');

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
  constructor({ config = {}, packs = [], store = new Store(), clock = () => new Date(), llm = null, memory = null, ai = null } = {}) {
    // lang: 'auto' follows the text, then defaultLang. French when nothing tells us (Moroccan shop, FR/EN demo).
    this.config = { lang: 'auto', defaultLang: 'fr', name: 'Pilot', vars: {}, ...config };
    this.packs = packs;
    this.store = store;
    this.clock = clock;
    this.llm = llm;
    this.ai = ai; // optional local model (see src/core/localai.js)
    this.memory = memory || new Memory();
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
    this.reindex();
  }

  /** (Re)build the understanding layer: seed examples + everything learned. Cheap, call it any time. */
  reindex() {
    const nlu = new Nlu();
    const neg = new Nlu();
    const sp = new Speller();
    this.labels = new Map();
    for (const p of this.packs) {
      for (const [id, ex] of Object.entries(p.examples || {})) {
        for (const lang of ['en', 'fr']) {
          const list = Array.isArray(ex) ? ex : ex[lang] || [];
          list.forEach((t, i) => {
            nlu.add(id, t);
            sp.addText(t, 2);
            if (i === 0) this.labels.set(`${id}:${lang}`, t);
          });
        }
      }
      for (const w of p.vocab?.(this.store) || []) sp.addText(w, 3);
    }
    for (const c of this.config.intents || []) {
      const id = c.id;
      for (const t of c.examples || c.patterns || []) {
        nlu.add(id, t);
        sp.addText(t, 2);
      }
    }
    for (const w of CONCEPT_WORDS) sp.addText(w, 2);
    for (const w of [...STOP, ...FR_WORDS, ...EN_WORDS, ...COMMON]) sp.addText(w, 3);
    for (const it of this.intents) for (const [re] of it.patterns) sp.addPatternSource(re.source);
    // entity words (product names...) must not steer the intent: mask them in questions AND examples
    const mask = new Set();
    for (const p of this.packs) for (const w of p.vocab?.(this.store) || []) for (const t of tokenize(w)) if (!CONCEPT_WORDS.includes(t) && !STOP.has(t)) mask.add(t);
    const phrases = [];
    for (const p of this.packs) for (const w of p.vocab?.(this.store) || []) {
      const k = norm(w);
      if (k.split(' ').length >= 2) phrases.push(k);
    }
    phrases.sort((a, b) => b.length - a.length);
    nlu.setMask(mask, phrases);
    for (const d of this.kb.docs) {
      const e = d.entry;
      const id = `faq:${e.id || d.entry.q?.en || d.entry.q}`;
      const qs = typeof e.q === 'object' && e.q ? Object.values(e.q) : [e.q || ''];
      qs.forEach((q) => nlu.add(id, q));
      if (e.tags?.length) nlu.add(id, e.tags.join(' '));
      sp.addText(qs.join(' '), 2);
      sp.addText((e.tags || []).join(' '), 2);
    }
    const mem = this.memory.data;
    for (const e of mem.examples) {
      nlu.add(e.intent, e.text, { learned: true });
      sp.addText(e.text, 2);
    }
    for (const t of mem.taught) {
      nlu.add(`taught:${t.id}`, t.q, { learned: true });
      sp.addText(t.q, 2);
    }
    for (const n of mem.negatives) neg.add(n.intent, n.text);
    this.nlu = nlu;
    this.neg = neg;
    this.speller = sp;
    this._memVersion = this.memory.version;
    this._vocabSig = this.vocabSig();
  }

  vocabSig() {
    return this.packs.map((p) => (p.vocab ? p.vocab(this.store).length : 0)).join(',');
  }

  /** Does the text mention a product/entity of the business data? (used to keep the model away from data questions) */
  mentionsEntity(text) {
    const toks = new Set(tokenize(text));
    for (const t of this.nlu?.mask || []) if (toks.has(t)) return true;
    return false;
  }

  /** Example phrase shown on buttons for an intent, in the user's language. */
  label(intentId, lang) {
    return this.labels.get(`${intentId}:${lang}`) || this.labels.get(`${intentId}:en`) || null;
  }

  learnFrom(text, intent, src = 'up') {
    if (!this.byId.has(intent)) return false;
    const added = this.memory.addExample(text, intent, src);
    this.memory.nudge(intent, 0.1);
    if (added) this.nlu.add(intent, text, { learned: true });
    this.memory.changed();
    return added;
  }

  penalize(text, intent) {
    this.memory.addNegative(text, intent);
    this.memory.nudge(intent, -0.2);
    this.neg.add(intent, text);
    this.memory.changed();
  }

  /** Remove anything taught/learned that mentions `target`. Returns how many items went. */
  forget(target) {
    const t = norm(target);
    if (!t) return 0;
    const d = this.memory.data;
    const hit = (s) => norm(s) === t || norm(s).includes(t);
    const before = d.taught.length + d.examples.length + d.aliases.length + d.negatives.length;
    d.taught = d.taught.filter((x) => !hit(x.q));
    d.examples = d.examples.filter((x) => !hit(x.text));
    d.aliases = d.aliases.filter((x) => !hit(x.from));
    d.negatives = d.negatives.filter((x) => !hit(x.text));
    const n = before - (d.taught.length + d.examples.length + d.aliases.length + d.negatives.length);
    if (n) {
      this.memory.changed();
      this.reindex();
    }
    return n;
  }

  newSession() {
    const pref = this.memory.fact('language');
    return { lang: pref || (this.config.lang === 'auto' ? null : this.config.lang), locked: !!pref, last: {}, pending: null, history: [], turnN: 0, turns: {}, lastTurn: null, clarify: null };
  }

  now() {
    return this.clock();
  }

  makeCtx(text, session) {
    const lang = session.lang || this.config.defaultLang || 'fr';
    const ctx = {
      text,
      raw: text,
      norm: norm(text),
      tokens: tokenize(text),
      lang,
      session,
      store: this.store,
      assistant: this,
      config: this.config,
      now: this.now(),
      fact: (k) => this.memory.fact(k),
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
    if (!raw) return { text: '', lang: session.lang || this.config.defaultLang || 'fr', intent: 'empty' };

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
    if (!session.lang) session.lang = this.config.defaultLang || 'fr';

    if (this._memVersion !== this.memory.version || this._vocabSig !== this.vocabSig()) this.reindex();
    session.turns ||= {};
    const ctx = this.makeCtx(raw, session);
    const out = await this.route(ctx);
    out.lang = session.lang;
    out.suggestions = out.suggestions || [];
    out.turn = (session.turnN = (session.turnN || 0) + 1);
    session.turns[out.turn] = { q: raw, intent: out.intent, alts: out.alts || [] };
    delete session.turns[out.turn - 40];
    if (!out.meta && out.intent !== 'cancelled') session.lastTurn = { turn: out.turn, q: raw, intent: out.intent };
    session.history.push({ u: raw, a: out.text, intent: out.intent });
    if (session.history.length > 20) session.history.shift();
    return out;
  }

  /** Apply taught aliases, then fix typos. Mutates ctx. */
  prepare(ctx) {
    let t = norm(ctx.raw).replace(/([a-z])\1{2,}/g, '$1');
    let changed = t !== norm(ctx.raw);
    for (const al of [...this.memory.data.aliases].sort((a, b) => b.from.length - a.from.length)) {
      if (t === al.from) {
        t = al.to;
        changed = true;
      } else {
        const re = new RegExp(`(^|\\s)${al.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=\\s|$)`);
        if (re.test(t)) {
          t = t.replace(re, `$1${al.to}`);
          changed = true;
        }
      }
    }
    const fx = this.speller.fix(t);
    ctx.fixes = fx.changes;
    if (changed || fx.changes.length) {
      ctx.text = fx.text;
      ctx.norm = norm(fx.text);
      ctx.tokens = tokenize(fx.text);
    }
    return ctx;
  }

  taughtAnswer(ctx) {
    const d = this.memory.data;
    if (!d.taught.length) return null;
    const key = norm(ctx.raw).replace(/([a-z])\1{2,}/g, '$1');
    const toks = new Set(tokenize(ctx.text));
    const jacc = (q) => {
      const b = new Set(tokenize(q));
      let i = 0;
      for (const t of toks) if (b.has(t)) i++;
      return i / (toks.size + b.size - i || 1);
    };
    let hit = d.taught.find((t) => norm(t.q) === key || jacc(t.q) === 1);
    if (!hit) {
      const r = this.nlu.rank(ctx.text, { only: (e) => e.intent.startsWith('taught:') })[0];
      const cand = r && d.taught.find((t) => `taught:${t.id}` === r.intent);
      if (cand && r.sim >= 0.6 && (jacc(cand.q) >= 0.7 || (r.sim >= 0.82 && jacc(cand.q) >= 0.4))) hit = cand;
    }
    if (!hit) return null;
    hit.hits = (hit.hits || 0) + 1;
    return { intent: 'taught', via: 'taught', confidence: 1, taughtId: hit.id, text: this.fill(hit.a, ctx) };
  }

  /** Score every intent: regex patterns + semantic similarity + learned nudges - learned vetoes. */
  rank(ctx) {
    const n = ctx.norm;
    const sem = new Map(this.nlu.rank(ctx.text).map((x) => [x.intent, x]));
    const veto = new Map(this.neg.rank(ctx.text).map((x) => [x.intent, x.sim]));
    const out = [];
    for (const it of this.intents) {
      let rx = 0;
      for (const [re, w] of it.patterns) if (re.test(n)) rx += w;
      const sim = sem.get(it.id)?.sim || 0;
      const sc = sim >= 0.3 ? sim * 8 * (sim >= 0.5 ? 1.25 : 1) : 0;
      let s = rx + sc + (it.priority || 0) * 0.01 + (this.memory.data.bias[it.id] || 0);
      if ((veto.get(it.id) || 0) >= 0.85) continue; // the user said this phrasing is NOT this intent
      if (s > 0) out.push({ it, s, rx, sim, via: sem.get(it.id)?.via });
    }
    return out.sort((a, b) => b.s - a.s);
  }

  /** Rank without running anything (used by teach mode). */
  rankText(text, session, { skipAlias = false } = {}) {
    const ctx = this.makeCtx(text, session);
    if (!skipAlias) this.prepare(ctx);
    else {
      const fx = this.speller.fix(ctx.raw);
      ctx.text = fx.text;
      ctx.norm = norm(fx.text);
    }
    return this.rank(ctx);
  }

  clarifyOptions(cands, lang, skipId = null) {
    const out = [];
    for (const c of cands) {
      if (c.it.id === skipId || out.some((o) => o.intent === c.it.id)) continue;
      if (c.sim < 0.25 && c.rx < 2) continue;
      const text = this.label(c.it.id, lang);
      if (text) out.push({ intent: c.it.id, text });
      if (out.length >= 3) break;
    }
    return out;
  }

  askWhich(ctx, options, q, intro) {
    ctx.session.clarify = { q, options };
    return {
      intent: 'clarify',
      clarify: true,
      confidence: 0.2,
      text: intro || ctx.L('I am not sure what you mean. Is it one of these?', 'Je ne suis pas sûr de comprendre. Est-ce l\'une de ces demandes ?'),
      suggestions: options.map((o) => o.text),
      alts: options.map((o) => o.intent),
    };
  }

  async resolveClarify(ctx) {
    const { session } = ctx;
    const cl = session.clarify;
    session.clarify = null;
    const n = norm(ctx.raw);
    let pick = null;
    if (/^[1-3]$/.test(n) && cl.options[Number(n) - 1]) pick = cl.options[Number(n) - 1];
    if (!pick) pick = cl.options.find((o) => norm(o.text) === n);
    if (!pick && /^(none|aucun|aucune|neither|ni l'un ni l'autre|no|non)[.! ]*$/.test(n)) {
      return {
        intent: 'clarify.none',
        text: ctx.L('Okay. Rephrase it, or teach me: when I say "..." answer "...".', 'D\'accord. Reformulez, ou apprenez-moi : quand je dis « ... » réponds « ... ».'),
      };
    }
    if (!pick) return null; // user moved on
    this.learnFrom(cl.q, pick.intent, 'clarify');
    this.memory.stat('clarified');
    this.memory.logEvent({ type: 'clarify', q: cl.q, to: pick.intent });
    this.memory.changed();
    this.reindex();
    const sub = this.makeCtx(cl.q, session);
    sub.forceIntent = pick.intent;
    const out = await this.route(sub);
    return { ...out, learned: true, text: `${ctx.L('Thanks, noted. ', 'Merci, noté. ')}${out.text || ''}` };
  }

  async route(ctx) {
    const { session } = ctx;
    const n0 = norm(ctx.raw);

    if (session.pending) {
      const p = session.pending;
      if (YES.test(n0)) {
        session.pending = null;
        const r = await p.run(ctx);
        return { intent: p.intent, ...r };
      }
      if (NO.test(n0)) {
        session.pending = null;
        return { intent: 'cancelled', text: ctx.L('Okay, cancelled. Nothing was changed.', "D'accord, annulé. Rien n'a été modifié.") };
      }
      session.pending = null; // user moved on
    }

    if (session.clarify && !ctx.forceIntent) {
      const r = await this.resolveClarify(ctx);
      if (r) return r;
    }

    if (!ctx.forceIntent) {
      const meta = await handleMeta(ctx, this);
      if (meta) return meta;
    }

    this.prepare(ctx);
    if (!ctx.forceIntent) {
      const taught = this.taughtAnswer(ctx);
      if (taught) return taught;
    }

    const cands = this.rank(ctx);
    const alts = cands.slice(0, 4).map((c) => c.it.id);
    const withAlts = (r) => ({ alts, ...r });
    const top = cands[0];

    if (ctx.forceIntent) {
      const it = this.byId.get(ctx.forceIntent);
      const r = it && (await it.handler(ctx));
      if (r && !r.confirm) return withAlts({ intent: it.id, via: 'learned', confidence: 0.9, ...r });
      if (r?.confirm) return withAlts(this.askConfirm(ctx, it, r));
    }

    const kbHit = this.kbAnswer(ctx);
    // A very specific FAQ beats a weak intent match
    if (kbHit && (!top || top.s < 3 || (top.rx < 2 && kbHit.s >= top.s - 0.3))) return withAlts(kbHit.reply);

    // Semantic-only matches must be convincing, otherwise we ask instead of guessing.
    const second = cands.find((c) => c.it.id !== top?.it.id);
    const convincing = (c) => {
      if (!c) return false;
      if (c.rx >= 2) return true;
      if (c.sim >= 0.5) return true;
      const rival = cands.find((x) => x.it.id !== c.it.id);
      return c.sim >= 0.3 && (!rival || c.s - rival.s >= 0.5);
    };

    for (const c of cands) {
      if (c.s < 2) break;
      if (!convincing(c)) continue;
      const r = await c.it.handler(ctx);
      if (r) {
        if (r.confirm) return withAlts(this.askConfirm(ctx, c.it, r));
        const via = c.rx >= 2 ? (c.sim >= 0.3 ? 'rules+semantic' : 'rules') : 'semantic';
        return withAlts({ intent: c.it.id, via, confidence: Math.min(1, c.s / 6), fixes: ctx.fixes?.length ? ctx.fixes : undefined, ...r });
      }
    }

    if (kbHit) return withAlts(kbHit.reply);

    for (const p of this.packs) {
      if (!p.fallback) continue;
      const r = await p.fallback(ctx);
      if (r) return withAlts({ intent: `${p.id}.fallback`, ...r });
    }

    if (this.ai) {
      try {
        const r = await this.ai.assist(ctx, this, cands);
        if (r) return withAlts(r);
      } catch (e) {
        /* the local model is optional: fall through */
      }
    }

    if (this.llm) {
      try {
        const r = await this.llm.ask(ctx, this);
        if (r) return { intent: 'llm', ...r };
      } catch (e) {
        /* fall through to the default message */
      }
    }

    // Unsure: offer the closest things instead of failing.
    const options = this.clarifyOptions(cands, ctx.lang);
    if (options.length) return this.askWhich(ctx, options, ctx.raw);

    return {
      intent: 'fallback',
      confidence: 0,
      text: ctx.L(
        "I did not understand that, and nothing I know is close enough to guess. You can teach me: when I say \"...\" answer \"...\". Or pick a suggestion.",
        'Je n\'ai pas compris, et rien de ce que je sais n\'est assez proche pour deviner. Vous pouvez m\'apprendre : quand je dis « ... » réponds « ... ». Ou choisissez une suggestion.'
      ),
      suggestions: this.suggestions(ctx.lang),
    };
  }

  askConfirm(ctx, it, r) {
    ctx.session.pending = { intent: it.id, run: r.confirm.run };
    return {
      intent: it.id,
      text: `${r.confirm.summary}\n${ctx.L('Confirm? (yes / no)', 'Confirmer ? (oui / non)')}`,
      suggestions: [ctx.L('yes', 'oui'), ctx.L('no', 'non')],
      needsConfirmation: true,
    };
  }

  /** Thumbs up/down on an earlier reply (rating +1 / -1). */
  feedback({ session, turn, rating }) {
    const lang = session.lang || this.config.defaultLang || 'fr';
    const L = (en, fr) => (lang === 'fr' ? fr : en);
    const t = session.turns?.[turn];
    if (!t) return { intent: 'meta.nothing', meta: true, text: L('I cannot find that answer any more.', 'Je ne retrouve plus cette réponse.'), lang };
    const real = this.byId.has(t.intent);
    this.memory.logEvent({ type: rating > 0 ? 'up' : 'down', q: t.q, intent: t.intent });
    if (rating > 0) {
      this.memory.stat('up');
      if (real) {
        this.learnFrom(t.q, t.intent, 'up');
        this.memory.nudge(t.intent, 0.1);
      }
      this.memory.changed();
      return { intent: 'meta.thanks', meta: true, learned: real, lang, text: L('Thanks! I will remember that this phrasing means that.', 'Merci ! Je retiens que cette formulation veut dire ça.') };
    }
    this.memory.stat('down');
    if (real) this.penalize(t.q, t.intent);
    else if (t.intent === 'faq') this.penalize(t.q, 'faq');
    this.memory.changed();
    const options = (t.alts || [])
      .filter((id) => id !== t.intent && this.byId.has(id))
      .map((id) => ({ intent: id, text: this.label(id, lang) }))
      .filter((o) => o.text)
      .slice(0, 3);
    session.lastTurn = { turn, q: t.q, intent: t.intent };
    if (options.length) {
      session.clarify = { q: t.q, options };
      return {
        intent: 'meta.sorry',
        meta: true,
        clarify: true,
        lang,
        text: L('Sorry about that. What did you mean? Pick one, or tell me: "that\'s wrong, it should be ..."', 'Désolé. Que vouliez-vous dire ? Choisissez, ou dites-moi : « c\'est faux, il faut répondre ... »'),
        suggestions: options.map((o) => o.text),
      };
    }
    return { intent: 'meta.sorry', meta: true, lang, text: L('Sorry about that. Tell me what I should have said: "that\'s wrong, it should be ..."', 'Désolé. Dites-moi ce que j\'aurais dû répondre : « c\'est faux, il faut répondre ... »') };
  }

  kbAnswer(ctx) {
    const veto = this.neg.rank(ctx.text, { only: (e) => e.intent === 'faq' })[0];
    if (veto && veto.sim >= 0.85) return null;
    const hits = this.kb.search(ctx.text, 2);
    const h = hits[0];
    let entry = null;
    let strong = false;
    let score = 0;
    if (h && h.coverage >= 0.5 && (h.score >= 3.2 && h.coverage >= 0.6 ? (strong = true) : h.score >= 1.6)) {
      entry = h.entry;
      score = h.score / 6;
    }
    // semantic route to a FAQ entry (typos, paraphrases, FR/EN mixing)
    const sem = this.nlu.rank(ctx.text, { only: (e) => e.intent.startsWith('faq:') })[0];
    let s8 = strong ? 6 : score * 6;
    if (sem && sem.sim >= 0.33 && (!entry || sem.sim > score)) {
      const found = this.kb.docs.find((d) => `faq:${d.entry.id || d.entry.q?.en || d.entry.q}` === sem.intent);
      if (found) {
        entry = found.entry;
        strong = sem.sim >= 0.6;
        score = sem.sim;
        s8 = sem.sim * 8;
      }
    }
    if (!entry) return null;
    const text = this.fill(KnowledgeBase.text(entry.a, ctx.lang), ctx);
    return { strong, s: s8, reply: { intent: 'faq', via: 'faq', text, confidence: Math.min(1, score), source: entry.id || null } };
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

  suggestions(lang = this.config.defaultLang || 'fr') {
    const out = [];
    for (const p of this.packs) for (const s of p.suggestions?.[lang] || []) out.push(s);
    return out.slice(0, 6);
  }

  describe() {
    return {
      name: this.config.name,
      defaultLang: this.config.defaultLang || 'fr',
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
