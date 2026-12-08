import { createAssistant, PRESETS } from './src/presets.js';
import { handleApi } from './src/api.js';

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
};

const T = {
  en: { dashboard: 'Dashboard', inventory: 'Inventory', orders: 'Orders', reorder: 'Reorder', faq: 'Knowledge', data: 'Data', placeholder: 'Ask in English or French...', send: 'Send', reset: 'Reset', business: 'Business' },
  fr: { dashboard: 'Tableau de bord', inventory: 'Inventaire', orders: 'Commandes', reorder: 'Réappro', faq: 'Connaissances', data: 'Données', placeholder: 'Posez votre question en français ou en anglais...', send: 'Envoyer', reset: 'Réinitialiser', business: 'Activité' },
};

let lang = (navigator.language || 'en').startsWith('fr') ? 'fr' : 'en';
let mode = 'local';
let presetName = new URLSearchParams(location.search).get('preset') || 'shop';
let assistant = null, session = null, sessionId = Math.random().toString(36).slice(2);
let meta = null, tab = null;
const tt = (k) => T[lang][k] || k;

// ---------- backends ----------
function loadLocal(name, fresh = false) {
  const key = `pilot:${name}`;
  let data = null;
  if (!fresh) { try { data = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* ignore */ } }
  let timer;
  const onChange = (d) => { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* quota */ } }, 300); };
  const a = createAssistant(name, { onChange });
  if (data) { a.store.data = data; }
  else a.store.changed();
  return a;
}
const sessions = new Map();
async function api(method, path, { query, body } = {}) {
  if (mode === 'remote') {
    const qs = query ? '?' + new URLSearchParams(query) : '';
    const r = await fetch(path + qs, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return r.json();
  }
  const out = await handleApi(assistant, { method, path, query, body, sessions });
  if (out.status >= 400) throw new Error(out.json.error);
  return out.json;
}
async function chatCall(message) {
  if (mode === 'remote') return api('POST', '/api/chat', { body: { message, sessionId } });
  if (!session) session = assistant.newSession();
  if (!session.locked) { /* auto-detect per message */ }
  return assistant.handle(message, session);
}

// ---------- rendering helpers ----------
const money = (n) => `${Math.round(n).toLocaleString('en-US')} MAD`;
function renderTable(t) {
  return el('table', {}, el('thead', {}, el('tr', {}, t.columns.map((c) => el('th', {}, c)))), el('tbody', {}, t.rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, badge(c)))))));
}
function badge(c) {
  if (typeof c === 'string' && /^(critical|high|normal|pending|paid|shipped|delivered|cancelled|ok)$/.test(c)) return el('span', { class: `tag ${c}` }, c);
  return c;
}
function drawBars(canvas, values, color = '#4f46e5') {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const g = canvas.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
  const max = Math.max(...values, 1), bw = w / values.length;
  g.fillStyle = color;
  values.forEach((v, i) => { const bh = (v / max) * (h - 8); g.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh); });
}
function drawForecast(canvas, history, forecast) {
  const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const g = canvas.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
  const all = [...history, ...forecast], max = Math.max(...all, 1), bw = w / all.length;
  all.forEach((v, i) => { const bh = (v / max) * (h - 8); g.fillStyle = i < history.length ? '#4f46e5' : '#f59e0b'; g.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh); });
}

// ---------- chat ----------
function addMsg(who, text, extra = {}) {
  const m = el('div', { class: `msg ${who}` }, text);
  if (extra.table) m.append(renderTable(extra.table));
  if (extra.chart) {
    const c = el('canvas'); m.append(c);
    requestAnimationFrame(() => extra.chart.type === 'forecast' ? drawForecast(c, extra.chart.history, extra.chart.forecast) : drawBars(c, extra.chart.values));
  }
  if (extra.meta) m.append(el('div', { class: 'meta' }, extra.meta));
  $('#log').append(m); const sc = () => { $('#log').scrollTop = $('#log').scrollHeight; }; sc(); requestAnimationFrame(sc); setTimeout(sc, 80);
}
function setChips(list = []) {
  const box = $('#chips'); box.replaceChildren(...list.slice(0, 6).map((s) => el('button', { onclick: () => send(s) }, s)));
}
async function send(text) {
  text = (text ?? $('#input').value).trim();
  if (!text) return;
  $('#input').value = '';
  addMsg('u', text);
  try {
    const r = await chatCall(text);
    if (r.lang && r.lang !== lang) setLang(r.lang, false);
    addMsg('b', r.text, { table: r.table, chart: r.chart, meta: r.intent && r.intent !== 'fallback' ? r.intent : '' });
    setChips(r.suggestions);
    if (/adjust|set_status|create_po|order|appt|ticket/.test(r.intent || '') || r.needsConfirmation === false) refreshPanel();
  } catch (e) { addMsg('b', 'Error: ' + e.message); }
}

// ---------- panels ----------
const hasPack = (id) => meta.packs.some((p) => p.id === id);
function tabsFor() {
  const t = [];
  if (hasPack('ecommerce')) t.push('dashboard', 'inventory', 'orders', 'reorder');
  t.push('faq', 'data');
  return t;
}
function renderTabs() {
  const tabs = tabsFor();
  if (!tabs.includes(tab)) tab = tabs[0];
  $('#tabs').replaceChildren(...tabs.map((k) => el('button', { class: k === tab ? 'on' : '', onclick: () => { tab = k; renderTabs(); refreshPanel(); } }, tt(k))));
}
async function refreshPanel() {
  const p = $('#panel');
  try {
    if (tab === 'dashboard') {
      const [k, rev, top] = await Promise.all([api('GET', '/api/kpis'), api('GET', '/api/analytics/revenue', { query: { days: 30 } }), api('GET', '/api/analytics/top', { query: { days: 30, limit: 5 } })]);
      const ch = k.revenueChangePct;
      p.replaceChildren(
        el('div', { class: 'kpis' },
          kpi(lang === 'fr' ? 'CA 30 j' : 'Revenue 30d', money(k.revenue30), ch == null ? '' : `${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(1)}%`, ch >= 0),
          kpi(lang === 'fr' ? 'Commandes' : 'Orders', k.orders30), kpi(lang === 'fr' ? 'Panier moyen' : 'Avg basket', money(k.aov30)),
          kpi(lang === 'fr' ? 'Valeur du stock' : 'Stock value', money(k.stockValue)), kpi(lang === 'fr' ? 'Stock bas' : 'Low stock', k.lowStock), kpi(lang === 'fr' ? 'En rupture' : 'Out of stock', k.outOfStock)),
        el('h3', {}, lang === 'fr' ? 'Chiffre d\'affaires par jour' : 'Revenue per day'), (() => { const c = el('canvas'); requestAnimationFrame(() => drawBars(c, rev.map((d) => d.total))); return c; })(),
        el('h3', {}, lang === 'fr' ? 'Meilleures ventes' : 'Top sellers'), renderTable({ columns: [lang === 'fr' ? 'Produit' : 'Product', lang === 'fr' ? 'Unités' : 'Units', lang === 'fr' ? 'CA' : 'Revenue'], rows: top.map((r) => [r.name, r.units, money(r.revenue)]) }));
    } else if (tab === 'inventory') {
      const q = p.querySelector('input')?.value || '';
      const rows = await api('GET', '/api/products', { query: { q, limit: 100 } });
      const search = p.querySelector('input') || el('input', { placeholder: lang === 'fr' ? 'Rechercher...' : 'Search...', oninput: debounce(refreshPanel, 200) });
      const tbl = renderTable({ columns: ['SKU', lang === 'fr' ? 'Produit' : 'Product', lang === 'fr' ? 'Prix' : 'Price', 'Stock', lang === 'fr' ? 'Seuil' : 'Reorder'], rows: rows.map((r) => [r.sku, lang === 'fr' ? r.nameFr : r.name, money(r.price), r.stock, r.reorderPoint]) });
      [...tbl.tBodies[0].rows].forEach((tr, i) => { tr.className = 'clickable'; if (rows[i].stock <= rows[i].reorderPoint) tr.cells[3].style.color = 'var(--bad)'; tr.onclick = () => send(`${lang === 'fr' ? 'stock de' : 'stock of'} ${rows[i].sku}`); });
      p.replaceChildren(el('div', { class: 'toolbar' }, search), tbl, el('p', { class: 'note' }, lang === 'fr' ? 'Cliquez sur une ligne pour interroger l\'assistant.' : 'Click a row to ask the assistant about it.'));
      search.focus(); search.setSelectionRange(q.length, q.length); search.value = q;
    } else if (tab === 'orders') {
      const rows = await api('GET', '/api/orders', { query: { limit: 30 } });
      const tbl = renderTable({ columns: ['#', 'Date', lang === 'fr' ? 'Client' : 'Customer', 'Total', lang === 'fr' ? 'Statut' : 'Status'], rows: rows.map((o) => [o.id, o.createdAt.slice(0, 10), o.customer || '-', money(o.total), o.status]) });
      [...tbl.tBodies[0].rows].forEach((tr, i) => { tr.className = 'clickable'; tr.onclick = () => send(`${lang === 'fr' ? 'commande' : 'order'} ${rows[i].id}`); });
      p.replaceChildren(tbl);
    } else if (tab === 'reorder') {
      const rows = await api('GET', '/api/reorder');
      const tbl = renderTable({ columns: [lang === 'fr' ? 'Produit' : 'Product', 'Stock', lang === 'fr' ? 'Couv. (j)' : 'Cover (d)', lang === 'fr' ? 'Qté' : 'Qty', lang === 'fr' ? 'Coût' : 'Cost', lang === 'fr' ? 'Fournisseur' : 'Supplier', lang === 'fr' ? 'Urgence' : 'Urgency'], rows: rows.map((r) => [r.name, r.stock, r.daysOfCover ?? '-', r.suggestedQty, money(r.estCost), r.supplier || '-', r.urgency]) });
      p.replaceChildren(tbl, el('p', { class: 'note' }, lang === 'fr' ? 'Prévision de demande + stock de sécurité, moins les commandes fournisseurs en cours. Dites « créer les bons de commande » dans le chat.' : 'Demand forecast + safety stock, minus open purchase orders. Say "create purchase orders" in the chat.'));
    } else if (tab === 'faq') {
      const qf = el('input', { placeholder: lang === 'fr' ? 'Question' : 'Question' }), af = el('textarea', { rows: 3, placeholder: lang === 'fr' ? 'Réponse' : 'Answer' });
      p.replaceChildren(
        el('h3', {}, lang === 'fr' ? 'Apprendre une nouvelle réponse' : 'Teach a new answer'),
        el('p', { class: 'note' }, lang === 'fr' ? 'Ajoutez une paire question/réponse. L\'assistant l\'utilise immédiatement, dans la langue de votre texte.' : 'Add a question/answer pair. The assistant uses it immediately. (Demo: stored in this browser only.)'),
        el('div', { class: 'form-grid' }, qf, af, el('button', { onclick: async () => {
          if (!qf.value.trim() || !af.value.trim()) return;
          await api('POST', '/api/faq', { body: { q: qf.value, a: af.value } });
          addMsg('b', lang === 'fr' ? `Appris. Essayez : « ${qf.value} »` : `Learned. Try asking: "${qf.value}"`); qf.value = ''; af.value = '';
        } }, lang === 'fr' ? 'Ajouter' : 'Add')),
        el('h3', {}, lang === 'fr' ? 'Capacités' : 'Capabilities'), el('p', { class: 'note' }, meta.packs.map((x) => x.name[lang]).join(' · ') + ` · ${meta.faqEntries} FAQ`),
        el('p', { class: 'note' }, meta.intents.map((i) => i.id).join(', ')));
    } else if (tab === 'data') {
      const d = mode === 'local' ? assistant.store.data : null;
      p.replaceChildren(d ? el('div', {}, Object.entries(d).map(([k, v]) => el('details', {}, el('summary', {}, `${k} (${v.length})`), el('pre', {}, JSON.stringify(v.slice(0, 5), null, 1))))) : el('p', { class: 'note' }, 'Use the REST API: GET /api/products, /api/orders, /api/kpis ...'));
    }
  } catch (e) { p.replaceChildren(el('p', { class: 'note' }, 'Error: ' + e.message)); }
}
function kpi(label, value, delta = '', up = true) { return el('div', { class: 'kpi' }, el('span', {}, label), el('b', {}, value), delta ? el('div', { class: up ? 'up' : 'down' }, delta) : null); }
function debounce(fn, ms) { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; }

// ---------- boot ----------
function setLang(l, announce = true) {
  lang = l;
  if (session) { session.lang = l; session.locked = announce ? true : session.locked; }
  document.documentElement.lang = l;
  document.querySelectorAll('#langseg button').forEach((b) => b.classList.toggle('on', b.dataset.l === l));
  $('#input').placeholder = tt('placeholder');
  $('#form button[type=submit]').textContent = tt('send');
  $('#reset').textContent = tt('reset');
  document.querySelector('label').firstChild.textContent = tt('business') + ' ';
  if (meta) { renderTabs(); refreshPanel(); }
}
async function start(name, fresh = false) {
  if (mode === 'local') { assistant = loadLocal(name, fresh); session = assistant.newSession(); session.lang = lang; sessions.clear(); meta = await api('GET', '/api/meta'); }
  else meta = await api('GET', '/api/meta');
  $('#biz').textContent = meta.name;
  $('#mode').textContent = mode === 'local' ? 'Live demo: runs entirely in your browser, no server' : 'Connected to Pilot server';
  $('#log').replaceChildren(); sessionId = Math.random().toString(36).slice(2);
  addMsg('b', lang === 'fr' ? `Bonjour ! Je suis l'assistant de ${meta.name}. Posez-moi une question, ou tapez « aide ».` : `Hello! I am the assistant of ${meta.name}. Ask me anything, or type "help".`);
  const sug = mode === 'local' ? assistant.suggestions(lang) : [];
  setChips(sug);
  renderTabs(); refreshPanel();
}
(async function init() {
  const sel = $('#preset');
  for (const [k, v] of Object.entries(PRESETS)) sel.append(el('option', { value: k }, v.label.en));
  sel.value = PRESETS[presetName] ? presetName : 'shop';
  // Server mode if an API answers on the same origin (not on GitHub Pages).
  try {
    const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 800);
    const r = await fetch('/api/meta', { signal: ctrl.signal });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) { mode = 'remote'; sel.disabled = true; $('#reset').style.display = 'none'; }
  } catch { /* stay local */ }
  sel.onchange = () => { presetName = sel.value; start(presetName); };
  $('#reset').onclick = () => start(presetName, true);
  $('#form').onsubmit = (e) => { e.preventDefault(); send(); };
  document.querySelectorAll('#langseg button').forEach((b) => (b.onclick = () => setLang(b.dataset.l)));
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) $('#mic').onclick = () => { const r = new SR(); r.lang = lang === 'fr' ? 'fr-FR' : 'en-US'; r.onresult = (e) => { $('#input').value = e.results[0][0].transcript; send(); }; r.start(); };
  else $('#mic').style.display = 'none';
  setLang(lang, false);
  await start(sel.value);
})();
