// Everything Pilot learns lives here, as plain JSON, so it can be saved (localStorage / a file),
// exported, imported and wiped. The business data (stock, orders...) is NOT in here.
export const MEMORY_VERSION = 1;
const empty = () => ({
  v: MEMORY_VERSION,
  taught: [], // {id, q, a, lang, hits, ts}  exact "when I say X answer Y"
  examples: [], // {text, intent, src: 'up'|'correction'|'clarify'|'model', ts}  new phrasings for an intent
  negatives: [], // {text, intent, ts}  "this phrasing is NOT that intent"
  aliases: [], // {from, to, ts}  "X means Y"
  bias: {}, // intent -> small score nudge from thumbs up/down
  facts: {}, // key -> {value, ts}
  notes: [], // free-text things to remember
  stats: { up: 0, down: 0, taught: 0, learned: 0, clarified: 0, corrected: 0 },
  log: [], // last feedback events
});

export class Memory {
  constructor(data = null, onChange = null) {
    this.data = { ...empty(), ...(data || {}) };
    this.data.stats = { ...empty().stats, ...(this.data.stats || {}) };
    this.onChange = onChange;
    this.version = 0; // bumps on every change so the engine knows to rebuild its indexes
  }
  changed() {
    this.version++;
    if (this.onChange) this.onChange(this.data);
  }
  nextId() {
    return this.data.taught.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  }
  stat(k, n = 1) {
    this.data.stats[k] = (this.data.stats[k] || 0) + n;
  }
  addTaught(q, a, lang) {
    const t = { id: this.nextId(), q: String(q).slice(0, 300), a: String(a).slice(0, 2000), lang: lang || null, hits: 0, ts: Date.now() };
    this.data.taught.push(t);
    this.stat('taught');
    this.changed();
    return t;
  }
  addExample(text, intent, src = 'up') {
    const key = String(text).trim();
    if (!key || this.data.examples.some((e) => e.intent === intent && e.text === key)) return false;
    this.data.examples.push({ text: key.slice(0, 300), intent, src, ts: Date.now() });
    if (this.data.examples.length > 2000) this.data.examples.shift();
    this.stat('learned');
    this.changed();
    return true;
  }
  addNegative(text, intent) {
    const key = String(text).trim();
    if (!key || this.data.negatives.some((e) => e.intent === intent && e.text === key)) return;
    this.data.negatives.push({ text: key.slice(0, 300), intent, ts: Date.now() });
    if (this.data.negatives.length > 1000) this.data.negatives.shift();
    this.changed();
  }
  addAlias(from, to) {
    this.data.aliases = this.data.aliases.filter((a) => a.from !== from);
    this.data.aliases.push({ from, to, ts: Date.now() });
    this.changed();
  }
  nudge(intent, d) {
    const b = (this.data.bias[intent] || 0) + d;
    this.data.bias[intent] = Math.max(-3, Math.min(3, Math.round(b * 100) / 100));
  }
  setFact(key, value) {
    this.data.facts[key] = { value: String(value).slice(0, 300), ts: Date.now() };
    this.changed();
  }
  fact(key) {
    return this.data.facts[key]?.value ?? null;
  }
  forgetFact(key) {
    const had = key in this.data.facts;
    delete this.data.facts[key];
    if (had) this.changed();
    return had;
  }
  addNote(text) {
    this.data.notes.push({ text: String(text).slice(0, 500), ts: Date.now() });
    this.changed();
  }
  logEvent(e) {
    this.data.log.push({ ...e, ts: Date.now() });
    if (this.data.log.length > 200) this.data.log.shift();
  }
  clear() {
    this.data = empty();
    this.changed();
  }
  export() {
    return JSON.parse(JSON.stringify(this.data));
  }
  /** Import a previous export. merge=true keeps what is already here. */
  import(obj, { merge = true } = {}) {
    if (!obj || typeof obj !== 'object' || !('v' in obj)) throw new Error('not a Pilot memory export');
    const inc = { ...empty(), ...obj };
    if (!merge) this.data = inc;
    else {
      const d = this.data;
      for (const t of inc.taught || []) if (!d.taught.some((x) => x.q === t.q)) d.taught.push({ ...t, id: this.nextId() });
      for (const e of inc.examples || []) if (!d.examples.some((x) => x.text === e.text && x.intent === e.intent)) d.examples.push(e);
      for (const e of inc.negatives || []) if (!d.negatives.some((x) => x.text === e.text && x.intent === e.intent)) d.negatives.push(e);
      for (const a of inc.aliases || []) if (!d.aliases.some((x) => x.from === a.from)) d.aliases.push(a);
      for (const [k, v] of Object.entries(inc.bias || {})) d.bias[k] = (d.bias[k] || 0) + v;
      for (const [k, v] of Object.entries(inc.facts || {})) if (!(k in d.facts)) d.facts[k] = v;
      d.notes.push(...(inc.notes || []).filter((n) => !d.notes.some((x) => x.text === n.text)));
      for (const [k, v] of Object.entries(inc.stats || {})) d.stats[k] = (d.stats[k] || 0) + v;
    }
    this.changed();
    return this.summary();
  }
  summary() {
    const d = this.data;
    return { taught: d.taught.length, examples: d.examples.length, negatives: d.negatives.length, aliases: d.aliases.length, facts: Object.keys(d.facts).length, notes: d.notes.length, stats: d.stats };
  }
}
