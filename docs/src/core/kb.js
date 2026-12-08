// Tiny BM25 knowledge base. Works for FAQs, policies, course info, anything text.
import { contentTokens, stem as baseStem } from './text.js';

// light stemmer: shared 6-letter prefix lets "deliver" match "delivery"
const stem = (t) => (t.length >= 7 ? t.slice(0, 6) : baseStem(t));

export class KnowledgeBase {
  /** entries: [{id?, q:{fr,en}|string, a:{fr,en}|string, tags?:[]}] */
  constructor(entries = []) {
    this.docs = [];
    this.df = new Map();
    this.avg = 1;
    entries.forEach((e) => this.add(e));
  }

  static text(v, lang) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    return v[lang] ?? v.en ?? v.fr ?? Object.values(v)[0] ?? '';
  }

  add(entry) {
    const all = [entry.q, entry.a, (entry.tags || []).join(' ')]
      .map((v) => (typeof v === 'object' && v ? Object.values(v).join(' ') : v || ''))
      .join(' ');
    const toks = contentTokens(all).map(stem);
    const tf = new Map();
    toks.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
    const qToks = new Set(
      contentTokens(typeof entry.q === 'object' && entry.q ? Object.values(entry.q).join(' ') : entry.q || '').map(stem)
    );
    this.docs.push({ entry, tf, len: toks.length, qToks });
    for (const t of tf.keys()) this.df.set(t, (this.df.get(t) || 0) + 1);
    this.avg = this.docs.reduce((s, d) => s + d.len, 0) / this.docs.length || 1;
  }

  search(query, limit = 3) {
    const qt = [...new Set(contentTokens(query).map(stem))];
    if (!qt.length) return [];
    const N = this.docs.length;
    const k1 = 1.4,
      b = 0.7;
    const out = [];
    for (const d of this.docs) {
      let s = 0;
      for (const t of qt) {
        const f = d.tf.get(t);
        if (!f) continue;
        const idf = Math.log(1 + (N + 1) / (this.df.get(t) + 0.5));
        s += (idf * (f * (k1 + 1))) / (f + k1 * (1 - b + (b * d.len) / this.avg));
        if (d.qToks.has(t)) s += idf * 0.5; // matches in the question count extra
      }
      if (s > 0) out.push({ entry: d.entry, score: s, coverage: qt.filter((t) => d.tf.has(t)).length / qt.length });
    }
    return out.sort((a, b2) => b2.score - a.score).slice(0, limit);
  }
}
