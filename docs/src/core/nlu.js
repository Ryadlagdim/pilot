// Free "embedding-style" understanding layer. No model, no network.
// Each phrase becomes a sparse vector of: concept-normalised words, word bigrams and character
// trigrams (so typos still overlap), weighted by TF-IDF. Intents are scored by cosine similarity
// against labelled example phrases. Learning = adding more labelled examples.
import { norm, tokenize, STOP, levenshtein } from './text.js';

// Words that mean (almost) the same thing in FR/EN collapse to one concept token.
const GROUPS = [
  ['stock', 'inventaire', 'inventory', 'stocks', 'rayon', 'shelves', 'shelf', 'etagere', 'etageres'],
  ['low', 'bas', 'basse', 'faible', 'faibles', 'short', 'running', 'presque', 'almost', 'nearly', 'epuise', 'epuises', 'epuisee', 'epuisees', 'manque', 'manquent', 'manquant', 'rupture', 'ruptures', 'depleted', 'critical', 'critique', 'nearing', 'attention'],
  ['sell', 'sold', 'vendre', 'vend', 'vendu', 'vendus', 'vendue', 'vendent', 'vente', 'ventes', 'sales', 'sale', 'move', 'moving', 'marchent', 'marche', 'flying', 'achete', 'buys', 'buy', 'purchased', 'sells', 'selling', 'sellers', 'seller', 'vendra', 'vendrons', 'vendrai'],
  ['money', 'revenue', 'revenu', 'revenus', 'income', 'turnover', 'recettes', 'recette', 'earnings', 'earn', 'earned', 'gagne', 'gagnes', 'gain', 'gains', 'chiffre', 'affaires', 'made', 'make', 'argent', 'profit', 'benefice'],
  ['best', 'top', 'meilleur', 'meilleurs', 'meilleure', 'meilleures', 'popular', 'populaire', 'populaires', 'stars', 'star', 'bestsellers', 'bestseller', 'favoris', 'favorite', 'favorites', 'most'],
  ['reorder', 'restock', 'racheter', 'recommander', 'reapprovisionner', 'reappro', 'reapprovisionnement', 'replenish', 'resupply', 'procure'],
  ['supplier', 'suppliers', 'fournisseur', 'fournisseurs', 'vendor', 'vendors'],
  ['forecast', 'prevision', 'previsions', 'prevoir', 'predict', 'prediction', 'projection', 'outlook', 'demand', 'demande', 'expect', 'attend', 'estimate', 'estimation'],
  ['product', 'products', 'produit', 'produits', 'article', 'articles', 'item', 'items', 'goods', 'marchandise', 'merchandise', 'stuff'],
  ['price', 'prix', 'cost', 'costs', 'coute', 'cout', 'tarif', 'tarifs', 'pricing'],
  ['dead', 'deadstock', 'dormant', 'dormants', 'invendu', 'invendus', 'slow', 'stuck', 'sitting', 'idle'],
  ['order', 'orders', 'commande', 'commandes', 'cmd'],
  ['ship', 'shipped', 'shipping', 'expedie', 'expediee', 'expedier', 'envoyer', 'envoye', 'envoyee', 'dispatch', 'dispatched', 'envoi'],
  ['show', 'montre', 'montrer', 'affiche', 'afficher', 'donne', 'give', 'list', 'liste', 'lister', 'voir', 'see', 'display', 'dis'],
  ['recent', 'recents', 'recentes', 'latest', 'newest', 'dernieres', 'dernier', 'derniers', 'new', 'nouvelles', 'nouvelle'],
  ['cheap', 'cheaper', 'budget', 'economique', 'abordable', 'moins'],
  ['summary', 'resume', 'overview', 'bilan', 'situation', 'briefing', 'picture', 'tableau', 'dashboard', 'report', 'rapport', 'daily', 'quotidien', 'journalier', 'kpi', 'kpis', 'portrait', 'porte'],
  ['pair', 'pairs', 'goes', 'go', 'accompagne', 'accompagner', 'associe', 'associer', 'complete', 'proposer', 'upsell', 'crosssell', 'complement', 'together', 'ensemble', 'suggest', 'suggerer', 'recommend', 'recommande', 'recommander'],
  ['hello', 'bonjour', 'salut', 'hi', 'hey', 'coucou', 'bonsoir', 'salam', 'slm', 'yo', 'wesh'],
  ['thanks', 'merci', 'thx', 'thank', 'shukran', 'cheers'],
  ['human', 'humain', 'person', 'agent', 'conseiller', 'quelqu', 'someone', 'advisor', 'representative'],
  ['appointment', 'rendez', 'vous', 'rdv', 'consultation', 'consulter', 'visit', 'visite', 'booking', 'reservation', 'doctor', 'docteur', 'medecin', 'dr'],
  ['available', 'disponible', 'disponibles', 'dispo', 'dispos', 'libre', 'libres', 'free', 'openings', 'opening', 'creneau', 'creneaux', 'slot', 'slots', 'place', 'places', 'availability'],
  ['cancel', 'annuler', 'annule', 'supprimer', 'delete', 'remove', 'enlever'],
  ['class', 'classes', 'cours', 'lecture', 'lessons', 'lesson', 'timetable', 'planning', 'schedule', 'agenda'],
  ['deadline', 'deadlines', 'echeance', 'echeances', 'due', 'rendre', 'rendu', 'devoir', 'devoirs', 'homework', 'assignment', 'assignments', 'exam', 'examen'],
  ['teacher', 'prof', 'professeur', 'enseignant', 'teaches', 'enseigne', 'instructor'],
  ['room', 'salle', 'amphi', 'classroom', 'where', 'ou', 'location'],
  ['return', 'retour', 'retourner', 'rendre', 'refund', 'rembourser', 'remboursement', 'exchange', 'echange', 'back'],
  ['delivery', 'livraison', 'livrer', 'delivered', 'livre', 'arrives', 'arrive', 'parcel', 'colis', 'package', 'shipping', 'expedition'],
  ['pay', 'payer', 'paiement', 'payment', 'payment', 'visa', 'carte', 'card', 'cash', 'mastercard'],
  ['hours', 'horaires', 'horaire', 'open', 'ouvert', 'ouverts', 'ouverture', 'close', 'closing', 'ferme', 'fermeture', 'fermez', 'closed', 'schedule'],
  ['contact', 'joindre', 'telephone', 'phone', 'appeler', 'email', 'mail', 'call', 'tel'],
  ['help', 'aide', 'aider', 'able', 'capable', 'capabilities', 'fonctions', 'fonctionnalites', 'sert', 'usage', 'utile', 'features'],
  ['never', 'nobody', 'none', 'nothing', 'jamais', 'personne', 'aucun', 'aucune', 'rien', 'zero', 'no', 'non', 'not'],
  ['total', 'worth', 'valeur', 'value'],
  ['future', 'will', 'vais', 'vas', 'va', 'vont', 'prochain', 'prochaine', 'prochains', 'prochaines', 'next', 'upcoming', 'coming', 'later', 'bientot', 'soon'],
];
const CANON = new Map();
for (const g of GROUPS) for (const w of g) if (!CANON.has(w)) CANON.set(w, g[0]);

export const CONCEPT_WORDS = [...CANON.keys()];

// light plural / ending folding so "mouses" ~ "mouse", "produits" ~ "produit"
const fold = (t) => (t.length > 4 ? t.replace(/(ies|es|s|x)$/, '') : t.replace(/s$/, ''));
export const concept = (t) => CANON.get(t) || CANON.get(fold(t)) || fold(t);

const KEEP = new Set(['not', 'no', 'never', 'pas', 'jamais', 'non', 'rien', 'nobody', 'personne', 'none', 'nothing', 'aucun', 'aucune']);
export function contentWords(text, mask = null) {
  return tokenize(text).filter((t) => (KEEP.has(t) || !STOP.has(t)) && (t.length > 1 || /\d/.test(t)) && !(mask && mask.has(t)));
}

export function features(text, mask = null, phrases = null) {
  let src = text;
  if (phrases && phrases.length) {
    let n = ' ' + tokenize(text).join(' ') + ' ';
    for (const p of phrases) if (n.includes(' ' + p + ' ')) n = n.replace(' ' + p + ' ', ' ');
    src = n;
  }
  const words = contentWords(src, mask);
  const f = new Map();
  const add = (k, w) => f.set(k, (f.get(k) || 0) + w);
  const cs = words.map(concept);
  words.forEach((w, i) => {
    add('w:' + cs[i], 1);
    if (cs[i] !== w) add('r:' + w, 0.3);
    if (w.length >= 4) {
      const g = `^${w}$`;
      const n = g.length - 2;
      for (let k = 0; k < n; k++) add('g:' + g.slice(k, k + 3), 0.22 / Math.sqrt(n));
    }
    if (i > 0) add(`b:${cs[i - 1]}_${cs[i]}`, 0.5);
  });
  return f;
}

export class Nlu {
  constructor() {
    this.ex = []; // {intent, text, key, f, learned}
    this.df = new Map();
    this.dirty = true;
    this.mask = null;
    this.phrases = null;
  }
  setMask(m, phrases = null) {
    this.mask = m;
    this.phrases = phrases;
    for (const e of this.ex) e.f = features(e.text, m, phrases);
    this.dirty = true;
  }
  add(intent, text, { learned = false, w = 1 } = {}) {
    const key = norm(text);
    if (!key) return false;
    if (this.ex.some((e) => e.intent === intent && e.key === key)) return false;
    this.ex.push({ intent, text, key, f: features(text, this.mask, this.phrases), learned, w });
    this.dirty = true;
    return true;
  }
  remove(pred) {
    const n = this.ex.length;
    this.ex = this.ex.filter((e) => !pred(e));
    if (this.ex.length !== n) this.dirty = true;
    return n - this.ex.length;
  }
  build() {
    if (!this.dirty) return;
    this.df = new Map();
    for (const e of this.ex) for (const k of e.f.keys()) this.df.set(k, (this.df.get(k) || 0) + 1);
    const N = this.ex.length + 1;
    for (const e of this.ex) {
      e.v = this.weigh(e.f, N);
      e.raw = this.weigh(e.f, N, false);
    }
    this.dirty = false;
  }
  weigh(f, N = this.ex.length + 1, normalise = true) {
    const v = new Map();
    let n2 = 0;
    for (const [k, w] of f) {
      const df = this.df.get(k) || 0;
      const x = w * (Math.log(1 + N / (1 + df)) + (df ? 0 : 0.3));
      v.set(k, x);
      n2 += x * x;
    }
    if (!normalise) return v;
    const n = Math.sqrt(n2) || 1;
    for (const [k, x] of v) v.set(k, x / n);
    return v;
  }
  vec(text) {
    this.build();
    return this.weigh(features(text, this.mask, this.phrases));
  }
  static cos(a, b) {
    let s = 0;
    const [x, y] = a.size < b.size ? [a, b] : [b, a];
    for (const [k, w] of x) {
      const o = y.get(k);
      if (o) s += w * o;
    }
    return s;
  }
  /** Ranked intents: [{intent, sim, via}] best first. */
  rank(text, { only = null } = {}) {
    this.build();
    const fq = features(text, this.mask, this.phrases);
    const q = this.weigh(fq);
    const qr = this.weigh(fq, this.ex.length + 1, false);
    let qTot = 0;
    for (const x of qr.values()) qTot += x;
    if (!q.size) return [];
    const best = new Map();
    for (const e of this.ex) {
      if (only && !only(e)) continue;
      // cosine (overall shape) blended with coverage (how much of the question this example explains)
      let cov = 0;
      for (const [k, x] of qr) if (e.raw.has(k)) cov += x;
      let s = 0.65 * Nlu.cos(q, e.v) + 0.35 * (qTot ? cov / qTot : 0);
      if (e.learned) s = Math.min(1, s * 1.12);
      const cur = best.get(e.intent);
      if (!cur) best.set(e.intent, { intent: e.intent, sim: s, via: e.text, n: 1, sum: s });
      else {
        cur.n++;
        cur.sum += s;
        if (s > cur.sim) {
          cur.sim = s;
          cur.via = e.text;
        }
      }
    }
    return [...best.values()].sort((a, b) => b.sim - a.sim);
  }
}

/** Typo correction against a vocabulary of words the assistant actually knows. */
export class Speller {
  constructor() {
    this.vocab = new Map();
  }
  addText(text, w = 1) {
    for (const t of tokenize(text)) if (t.length >= 4 && !/\d/.test(t)) this.vocab.set(t, (this.vocab.get(t) || 0) + w);
  }
  addPatternSource(src) {
    for (const m of String(src).matchAll(/[a-z]{4,}/g)) this.vocab.set(m[0], (this.vocab.get(m[0]) || 0) + 1);
  }
  correct(token) {
    if (token.length < 4 || /\d/.test(token) || this.vocab.has(token)) return token;
    if (this.vocab.has(fold(token))) return token;
    const lim = token.length >= 8 ? 2 : 1;
    let best = null;
    for (const [w, f] of this.vocab) {
      if (Math.abs(w.length - token.length) > lim) continue;
      if (w[0] !== token[0]) continue;
      const d = levenshtein(token, w);
      if (d > lim) continue;
      const score = d * 10 - Math.min(f, 5);
      if (!best || score < best.score) best = { w, score, d, tie: false };
      else if (score === best.score) best.tie = true;
    }
    return best && !best.tie ? best.w : token;
  }
  /** Returns {text, changes:[[from,to]]} */
  fix(text) {
    const changes = [];
    const out = norm(text)
      .split(/([^a-z0-9']+)/)
      .map((p) => {
        if (!/^[a-z']+$/.test(p)) return p;
        const c = this.correct(p);
        if (c !== p) changes.push([p, c]);
        return c;
      })
      .join('');
    return { text: changes.length ? out : text, changes };
  }
}
