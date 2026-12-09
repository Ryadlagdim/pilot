import { createAssistant, PRESETS } from './src/presets.js';
import { handleApi } from './src/api.js';
import { Memory } from './src/core/memory.js';
import { createLocalAI } from './src/core/localai.js';
import { MODELS, createBrowserModel } from './localai-client.js';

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
  en: { dashboard: 'Dashboard', inventory: 'Inventory', orders: 'Orders', reorder: 'Reorder', faq: 'Knowledge', brain: 'Brain', ai: 'Local AI', data: 'Data', placeholder: 'Ask in English or French...', send: 'Send', reset: 'Reset', business: 'Business' },
  fr: { dashboard: 'Tableau de bord', inventory: 'Inventaire', orders: 'Commandes', reorder: 'Réappro', faq: 'Connaissances', brain: 'Cerveau', ai: 'IA locale', data: 'Données', placeholder: 'Posez votre question en français ou en anglais...', send: 'Envoyer', reset: 'Réinitialiser', business: 'Activité' },
};

let lang = (navigator.language || 'en').startsWith('fr') ? 'fr' : 'en';
let mode = 'local';
let presetName = new URLSearchParams(location.search).get('preset') || 'shop';
let assistant = null, session = null, sessionId = Math.random().toString(36).slice(2);
let meta = null, tab = null;
let aiModel = null, aiLocal = null, aiState = { status: 'off', msg: '', pct: 0 };
const tt = (k) => T[lang][k] || k;

// ---------- backends ----------
function loadLocal(name, fresh = false) {
  const key = `pilot:${name}`;
  let data = null;
  if (!fresh) { try { data = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* ignore */ } }
  let timer;
  const onChange = (d) => { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* quota */ } }, 300); };
  const mkey = `pilot:${name}:memory`;
  const memory = new Memory();
  if (!fresh) { try { const m = JSON.parse(localStorage.getItem(mkey) || 'null'); if (m) memory.import(m, { merge: false }); } catch { /* ignore */ } }
  memory.onChange = () => { try { localStorage.setItem(mkey, JSON.stringify(memory.export())); } catch { /* quota */ } };
  const a = createAssistant(name, { onChange, memory });
  if (aiModel && localStorage.getItem('pilot:ai') === '1') a.ai = aiLocal;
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
  if (extra.turn != null) {
    const up = el('button', { class: 'fb', title: 'Good answer' }, '👍'), down = el('button', { class: 'fb', title: 'Wrong answer' }, '👎');
    const rate = async (rating) => {
      try {
        const r = mode === 'remote' ? await api('POST', '/api/feedback', { body: { sessionId, turn: extra.turn, rating } }) : assistant.feedback({ session, turn: extra.turn, rating });
        up.disabled = down.disabled = true; (rating > 0 ? up : down).classList.add('on');
        const note = (r && (r.text || r.message)) || '';
        if (rating < 0) addMsg('b', note || (lang === 'fr' ? 'Merci, je note que ce n\'était pas la bonne réponse. Dites-moi ce que vous vouliez : « non, je voulais ... »' : 'Thanks, noted that was wrong. Tell me what you meant: "no, I meant ..."'));
        if (tab === 'brain') refreshPanel();
      } catch (e) { addMsg('b', 'Error: ' + e.message); }
    };
    up.onclick = () => rate(1); down.onclick = () => rate(-1);
    m.append(el('div', { class: 'fbrow' }, up, down));
  }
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
    const bits = [];
    if (r.intent && r.intent !== 'fallback') bits.push(r.intent);
    if (r.via && r.via !== r.intent) bits.push(r.via === 'ai' || /model/.test(r.via) ? 'local-model' : r.via);
    if (r.fixes?.length) bits.push((lang === 'fr' ? 'corrigé : ' : 'fixed: ') + r.fixes.map((f) => (Array.isArray(f) ? f.join('→') : f.from ? `${f.from}→${f.to}` : f)).join(', '));
    addMsg('b', r.text, { table: r.table, chart: r.chart, meta: bits.join(' · '), turn: r.turn });
    setChips(r.suggestions);
    if (/adjust|set_status|create_po|order|appt|ticket/.test(r.intent || '') || r.needsConfirmation === false) refreshPanel();
  } catch (e) { addMsg('b', 'Error: ' + e.message); }
}

// ---------- panels ----------
const hasPack = (id) => meta.packs.some((p) => p.id === id);
function tabsFor() {
  const t = [];
  if (hasPack('ecommerce')) t.push('dashboard', 'inventory', 'orders', 'reorder');
  t.push('faq', 'brain', 'ai', 'data');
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
    } else if (tab === 'brain') {
      await renderBrain(p);
    } else if (tab === 'ai') {
      await renderAI(p);
    } else if (tab === 'data') {
      const d = mode === 'local' ? assistant.store.data : null;
      p.replaceChildren(d ? el('div', {}, Object.entries(d).map(([k, v]) => el('details', {}, el('summary', {}, `${k} (${v.length})`), el('pre', {}, JSON.stringify(v.slice(0, 5), null, 1))))) : el('p', { class: 'note' }, 'Use the REST API: GET /api/products, /api/orders, /api/kpis ...'));
    }
  } catch (e) { p.replaceChildren(el('p', { class: 'note' }, 'Error: ' + e.message)); }
}
async function renderBrain(p) {
  const m = await api('GET', '/api/memory');
  const sm = m.summary;
  const qf = el('input', { placeholder: lang === 'fr' ? 'Quand je dis...' : 'When I say...', id: 'tq' }), af = el('input', { placeholder: lang === 'fr' ? 'Répondre...' : 'Answer...', id: 'ta' });
  const file = el('input', { type: 'file', accept: 'application/json', style: 'display:none', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await api('POST', '/api/memory/import', { body: { data: JSON.parse(await f.text()), merge: true } }); refreshPanel(); addMsg('b', lang === 'fr' ? 'Mémoire importée.' : 'Memory imported.'); } catch (er) { addMsg('b', 'Import error: ' + er.message); }
  } });
  p.replaceChildren(
    el('p', { class: 'note' }, lang === 'fr' ? 'Ce que Pilot a appris de vous. Stocké dans ce navigateur (ou en JSON sur le serveur). Les données métier ne sont pas incluses.' : 'What Pilot has learned from you. Stored in this browser (or as JSON on the server). Business data is not included.'),
    el('div', { class: 'kpis' }, kpi(lang === 'fr' ? 'Réponses apprises' : 'Taught answers', sm.taught), kpi(lang === 'fr' ? 'Exemples appris' : 'Learned phrasings', sm.examples), kpi(lang === 'fr' ? 'Corrections' : 'Corrections', sm.negatives), kpi(lang === 'fr' ? 'Alias' : 'Aliases', sm.aliases), kpi(lang === 'fr' ? 'Faits retenus' : 'Remembered facts', sm.facts)),
    el('h3', {}, lang === 'fr' ? 'Enseigner' : 'Teach'),
    el('div', { class: 'form-grid' }, qf, af, el('button', { onclick: async () => {
      if (!qf.value.trim() || !af.value.trim()) return;
      await api('POST', '/api/teach', { body: { q: qf.value, a: af.value } });
      addMsg('b', lang === 'fr' ? `Appris. Essayez : « ${qf.value} »` : `Learned. Try: "${qf.value}"`); refreshPanel();
    } }, lang === 'fr' ? 'Apprendre' : 'Teach')),
    el('p', { class: 'note' }, lang === 'fr' ? 'Dans le chat : « quand je dis X réponds Y », « non, je voulais ... », « retiens que mon fournisseur est ... », « oublie ... ».' : 'In chat: "when I say X answer Y", "no, I meant ...", "remember that my supplier is ...", "forget ...".'),
    el('h3', {}, lang === 'fr' ? 'Appris' : 'Taught'),
    m.taught.length ? el('table', {}, el('tbody', {}, m.taught.map((t) => el('tr', {}, el('td', {}, t.q), el('td', {}, t.a), el('td', {}, el('button', { onclick: async () => { await api('POST', '/api/forget', { body: { target: t.q } }); refreshPanel(); } }, '✕')))))) : el('p', { class: 'note' }, '-'),
    el('h3', {}, lang === 'fr' ? 'Faits' : 'Facts'),
    Object.keys(m.facts).length ? el('table', {}, el('tbody', {}, Object.entries(m.facts).map(([k, v]) => el('tr', {}, el('td', {}, k), el('td', {}, typeof v === 'object' ? (v.value ?? JSON.stringify(v)) : String(v)))))) : el('p', { class: 'note' }, '-'),
    el('div', { class: 'toolbar', style: 'margin-top:14px' },
      el('button', { onclick: async () => { const d = await api('GET', '/api/memory/export'); const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })), download: `pilot-${presetName}-memory.json` }); a.click(); } }, 'Export'),
      el('button', { onclick: () => file.click() }, 'Import'), file,
      el('button', { onclick: async () => { if (confirm(lang === 'fr' ? 'Tout effacer ?' : 'Erase everything Pilot learned?')) { await api('DELETE', '/api/memory'); refreshPanel(); } } }, lang === 'fr' ? 'Tout effacer' : 'Clear')));
}
async function renderAI(p) {
  if (mode === 'remote') {
    const s = await api('GET', '/api/ai');
    p.replaceChildren(el('h3', {}, 'Local AI (server)'), el('p', { class: 'note' }, s.enabled ? `Enabled: ${s.name}. Stats: ${JSON.stringify(s.stats)}` : 'Not enabled. Start the server with LOCAL_MODEL=ollama:qwen2.5:0.5b (or llamacpp, plus LOCAL_MODEL_URL).'));
    return;
  }
  const sel = el('select', { id: 'aimodel' }, MODELS.map((m) => el('option', { value: m.id }, m.label)));
  const bar = el('progress', { max: 100, value: aiState.pct, id: 'aibar', style: aiState.status === 'loading' ? '' : 'display:none' });
  const status = el('p', { class: 'note', id: 'aistatus' }, aiState.msg || (aiState.status === 'ready' ? '' : 'Off.'));
  const on = aiState.status === 'ready' && aiLocal?.enabled;
  p.replaceChildren(
    el('p', { class: 'warn' }, lang === 'fr' ? '⚠ Optionnel : télécharge un petit modèle (environ 0,3 à 0,5 Go) une seule fois, puis le garde en cache. Il tourne dans votre navigateur (WebGPU sinon WASM, plus lent). Sur un appareil modeste, comptez plusieurs secondes par réponse.' : '⚠ Optional: downloads a small model (about 0.3 to 0.5 GB) once, then caches it. It runs in your browser (WebGPU, else slower WASM). On a modest device expect several seconds per answer.'),
    el('p', { class: 'note' }, lang === 'fr' ? 'Le moteur de règles reste le chemin rapide. Le modèle ne s\'occupe que des questions inconnues : il choisit une action connue ou reformule la FAQ. Les chiffres (stock, commandes) viennent toujours des outils, jamais du modèle. Licence Apache-2.0.' : 'The rule engine stays the fast path. The model only handles unknown questions: it picks a known action or rephrases the FAQ. Numbers (stock, orders) always come from the tools, never from the model. Apache-2.0 licensed.'),
    sel, el('div', { class: 'toolbar', style: 'margin-top:8px' },
      el('button', { id: 'aigo', onclick: () => enableAI(sel.value) }, aiState.status === 'ready' ? (lang === 'fr' ? 'Réactiver' : 'Re-enable') : 'Download & enable'),
      el('button', { id: 'aioff', onclick: () => { if (aiLocal) aiLocal.enabled = false; assistant.ai = null; localStorage.setItem('pilot:ai', '0'); aiState.status = aiModel ? 'ready' : 'off'; aiState.msg = 'Off.'; refreshPanel(); } }, lang === 'fr' ? 'Désactiver' : 'Turn off'),
      el('span', { class: 'tag ' + (on ? 'ok' : '') }, on ? 'ON' : 'OFF')), bar, status);
}
async function enableAI(modelId) {
  if (aiState.status === 'loading') return;
  try {
    if (!aiModel) {
      aiState = { status: 'loading', msg: 'Loading model...', pct: 0 };
      aiModel = createBrowserModel({ model: modelId, onProgress: (d) => {
        if (d.total) { aiState.pct = Math.round((d.loaded / d.total) * 100); aiState.msg = `Downloading ${d.file || ''} ${Math.round(d.loaded / 1e6)}/${Math.round(d.total / 1e6)} MB`; }
        else aiState.msg = d.status || 'Loading...';
        if (tab === 'ai') { const b = $('#aibar'); if (b) { b.style.display = ''; b.value = aiState.pct; } const s = $('#aistatus'); if (s) s.textContent = aiState.msg; }
      } });
      refreshPanel();
      const info = await aiModel.ready;
      aiLocal = createLocalAI({ generate: aiModel.generate, name: `browser/${modelId.split('/').pop()}` });
      aiLocal.model = aiModel;
      aiState = { status: 'ready', msg: `Ready on ${info.device} (${info.dtype}).`, pct: 100 };
    }
    aiLocal.enabled = true; assistant.ai = aiLocal; localStorage.setItem('pilot:ai', '1');
    window.__pilotAI = aiLocal;
  } catch (e) { aiModel = null; aiState = { status: 'error', msg: 'Failed: ' + e.message, pct: 0 }; }
  refreshPanel();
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
