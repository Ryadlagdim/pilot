// Text helpers shared by every pack: normalisation, language detection, fuzzy matching.
import { money } from './i18n.js';

export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2019\u2018`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

export const STOP = new Set(
  ('le la les un une des de du d l et ou en au aux a ce cet cette ces mon ma mes ton ta tes son sa ses je tu il elle on nous vous ils ' +
    'est sont y qui que quoi dans sur pour par avec sans il ya the an of to in on at is are do does did we you i me my our your it its ' +
    'and or for with what which how many much please svp stp s t quel quelle quels quelles combien est-ce there any some here now just all have has had be been am was were will would could should can may might').split(/\s+/)
);

export const tokenize = (s) => norm(s).split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean);
export const contentTokens = (s) => tokenize(s).filter((t) => !STOP.has(t) && t.length > 1);
export const stem = (t) => (t.length > 3 ? t.replace(/(s|x)$/, '') : t);

export const FR_WORDS = new Set(
  ('le la les des une du de est sont quel quelle combien avons nous vous je ai ont pas pour avec dans sur mon ma mes commande stock ' +
    'bonjour salut merci cherche montre aide ajoute retire rupture prevision chiffre affaires ventes produits produit quand comment ' +
    'oui non ou ce cette aujourd hui semaine mois demain rendez heure horaires heures ouvert livraison retour rembourser puis peux ' +
    'veux voudrais besoin dormant attente boutique bilan meilleures meilleur cette bas faible tapis souris casque clavier prix cout tarif expediee livree payee annule annulee reste combien qu est ce').split(/\s+/)
);
export const EN_WORDS = new Set(
  ('the is are what how many do does we you have has my our order stock hello hi thanks thank search show help add remove forecast ' +
    'revenue sales products product when where yes no today week month tomorrow appointment time hours open delivery return refund ' +
    'can could want would need please of to in on at for with and or from was were be been it its this that these those there ' +
    'here any some just all anything something everything running out low latest recent last next dead analysis summary ' +
    'suggestions restock reorder selling sold best sellers units unit prices costs value margin expected expect bought together ' +
    'also often similar recommend customers customer shipped shipping delivered pending paid cancelled canceled mark tracking ' +
    'status inventory items item quantity sku cheap expensive under over below above less more than available sold left ' +
    'remaining who which why not don doesnt isnt cant wont should must will shall may might good morning evening bye').split(/\s+/)
);

// words both languages share ("stock", "prix") say nothing about the language
const BOTH = new Set([...FR_WORDS].filter((w) => EN_WORDS.has(w)));

/** Returns 'fr', 'en' or null when it cannot tell. */
export function detectLang(text) {
  const raw = String(text ?? '');
  const toks = tokenize(raw);
  let fr = 0,
    en = 0;
  for (const t of toks) {
    if (BOTH.has(t)) continue;
    if (FR_WORDS.has(t)) fr += 1;
    else if (EN_WORDS.has(t)) en += 1;
  }
  if (/[éèêàùçâîôû]/i.test(raw)) fr += 1;
  if (/\b(l'|d'|j'|qu')/i.test(raw)) fr += 1;
  if (fr === en) return null;
  return fr > en ? 'fr' : 'en';
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** 0..1 similarity between two tokens, tolerant of typos. */
export function tokenSim(a, b) {
  if (a === b) return 1;
  const sa = stem(a),
    sb = stem(b);
  if (sa === sb) return 0.97;
  if (Math.min(sa.length, sb.length) < 4) return 0;
  const d = levenshtein(sa, sb);
  const max = Math.max(sa.length, sb.length);
  const sim = 1 - d / max;
  return sim >= 0.78 ? sim : 0;
}

/**
 * How well does `candidate` (a name) appear inside `queryTokens`?
 * Returns {score, matched}. Score is the fraction of the candidate's content
 * tokens that were found in the query (fuzzy).
 */
export function nameMatch(queryTokens, candidate) {
  const ct = contentTokens(candidate);
  if (!ct.length) return { score: 0, matched: 0 };
  let sum = 0,
    matched = 0;
  for (const c of ct) {
    let best = 0;
    for (const q of queryTokens) best = Math.max(best, tokenSim(q, c));
    if (best > 0) matched++;
    sum += best;
  }
  return { score: sum / ct.length, matched };
}

export function numbers(text) {
  return [...norm(text).matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
}

/** "ce mois", "this week", "7 jours", "last 30 days" -> {key, days} */
export function period(text, fallback = { key: 'month', days: 30 }) {
  const t = norm(text);
  let m = t.match(/(\d+)\s*(?:derniers?\s*)?(jours?|days?|semaines?|weeks?|mois|months?)/);
  if (m) {
    const n = Number(m[1]);
    const u = m[2];
    const days = /sem|week/.test(u) ? n * 7 : /mois|month/.test(u) ? n * 30 : n;
    return { key: `${days}d`, days };
  }
  if (/aujourd|today|ce jour/.test(t)) return { key: 'today', days: 1 };
  if (/hier|yesterday/.test(t)) return { key: 'yesterday', days: 1, offset: 1 };
  if (/semaine|week/.test(t)) return { key: 'week', days: 7 };
  if (/\bmois\b|month/.test(t)) return { key: 'month', days: 30 };
  if (/\bannee\b|\bans?\b|year/.test(t)) return { key: 'year', days: 365 };
  if (/trimestre|quarter/.test(t)) return { key: 'quarter', days: 90 };
  return fallback;
}

/** Money in the reader's number format: "1,234 MAD" in English, "1 234 MAD" in French. */
export const fmtMoney = (n, cur = 'MAD', lang = 'en') => money(n, cur, lang);

export const pad = (n) => String(n).padStart(2, '0');
export const isoDate = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

export function rng(seed = 1) {
  // mulberry32: deterministic demo data
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
