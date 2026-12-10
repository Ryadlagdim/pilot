import { createAssistant, PRESETS } from './src/presets.js';
import { handleApi } from './src/api.js';
import { Memory } from './src/core/memory.js';
import { createLocalAI } from './src/core/localai.js';
import { MODELS, createBrowserModel } from './localai-client.js';
import { tr, label, money as fmtMoney } from './src/core/i18n.js';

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

// ---------- language ----------
// Stored choice, then ?lang=, then French. French is the default for every
// visitor whatever the browser language; EN is an explicit choice (button or ?lang=en).
const qs = new URLSearchParams(location.search);
function savedLang() {
  const q = qs.get('lang');
  if (q === 'fr' || q === 'en') return q;
  try {
    const s = localStorage.getItem('pilot:lang');
    if (s === 'fr' || s === 'en') return s;
  } catch { /* private mode */ }
  return 'fr';
}
let lang = savedLang();
const t = (k, vars) => tr(lang, k, vars);
const lab = (v) => label(lang, v);
const money = (n) => fmtMoney(n, 'MAD', lang);
// product rows come from the API with both names; show the reader's one
const productName = (r) => (lang === 'fr' ? r.nameFr || r.name : r.name);

/** Static words in index.html, so a screen is never half translated. */
function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t('app.title');
  document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach((n) => n.setAttribute('title', t(n.dataset.i18nTitle)));
  document.querySelectorAll('[data-i18n-placeholder]').forEach((n) => n.setAttribute('placeholder', t(n.dataset.i18nPlaceholder)));
}

let mode = 'local';
let presetName = qs.get('preset') || 'shop';
let assistant = null, session = null, sessionId = Math.random().toString(36).slice(2);
let meta = null, tab = null;
let aiModel = null, aiLocal = null, aiState = { status: 'off', msg: '', pct: 0 };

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
    const q = { ...(query || {}), lang };
    const r = await fetch(path + '?' + new URLSearchParams(q), { method, headers: { 'content-type': 'application/json', 'accept-language': lang }, body: body ? JSON.stringify({ ...body, lang }) : undefined });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error || `${r.status}`);
    return out;
  }
  const out = await handleApi(assistant, { method, path, query, body, sessions, lang });
  if (out.status >= 400) throw new Error(out.json.error);
  return out.json;
}
async function chatCall(message) {
  if (mode === 'remote') return api('POST', '/api/chat', { body: { message, sessionId } });
  if (!session) session = assistant.newSession();
  return assistant.handle(message, session);
}

// ---------- rendering helpers ----------
function renderTable(tb) {
  return el('table', {}, el('thead', {}, el('tr', {}, tb.columns.map((c) => el('th', {}, c)))), el('tbody', {}, tb.rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, badge(c)))))));
}
function badge(c) {
  if (typeof c === 'string' && /^(critical|high|normal|low|pending|paid|shipped|delivered|cancelled|ok|open|closed|booked|urgent)$/.test(c)) return el('span', { class: `tag ${c}` }, lab(c));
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
    const up = el('button', { class: 'fb', title: t('chat.good') }, '👍'), down = el('button', { class: 'fb', title: t('chat.wrong') }, '👎');
    const rate = async (rating) => {
      try {
        const r = mode === 'remote' ? await api('POST', '/api/feedback', { body: { sessionId, turn: extra.turn, rating } }) : assistant.feedback({ session, turn: extra.turn, rating });
        up.disabled = down.disabled = true; (rating > 0 ? up : down).classList.add('on');
        const note = (r && (r.text || r.message)) || '';
        if (rating < 0) addMsg('b', note || t('chat.thanksWrong'));
        if (tab === 'brain') refreshPanel();
      } catch (e) { addMsg('b', t('chat.error') + e.message); }
    };
    up.onclick = () => rate(1); down.onclick = () => rate(-1);
    m.append(el('div', { class: 'fbrow' }, up, down));
  }
  $('#log').append(m); const sc = () => { $('#log').scrollTop = $('#log').scrollHeight; }; sc(); requestAnimationFrame(sc); setTimeout(sc, 80);
  return m;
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
    if (r.via && r.via !== r.intent) bits.push(r.via === 'ai' || /model/.test(r.via) ? t('chat.localModel') : r.via);
    if (r.fixes?.length) bits.push(t('chat.fixed') + r.fixes.map((f) => (Array.isArray(f) ? f.join('→') : f.from ? `${f.from}→${f.to}` : f)).join(', '));
    addMsg('b', r.text, { table: r.table, chart: r.chart, meta: bits.join(' · '), turn: r.turn });
    setChips(r.suggestions);
    if (/adjust|set_status|create_po|order|appt|ticket/.test(r.intent || '') || r.needsConfirmation === false) refreshPanel();
  } catch (e) { addMsg('b', t('chat.error') + e.message); }
}

// ---------- panels ----------
const hasPack = (id) => meta.packs.some((p) => p.id === id);
function tabsFor() {
  const list = [];
  if (hasPack('ecommerce')) list.push('dashboard', 'inventory', 'orders', 'reorder');
  list.push('faq', 'brain', 'ai', 'data');
  return list;
}
function renderTabs() {
  const tabs = tabsFor();
  if (!tabs.includes(tab)) tab = tabs[0];
  $('#tabs').replaceChildren(...tabs.map((k) => el('button', { class: k === tab ? 'on' : '', onclick: () => { tab = k; renderTabs(); refreshPanel(); } }, t(`tab.${k}`))));
}
async function refreshPanel() {
  const p = $('#panel');
  try {
    if (tab === 'dashboard') {
      const [k, rev, top] = await Promise.all([api('GET', '/api/kpis'), api('GET', '/api/analytics/revenue', { query: { days: 30 } }), api('GET', '/api/analytics/top', { query: { days: 30, limit: 5 } })]);
      const ch = k.revenueChangePct;
      p.replaceChildren(
        el('div', { class: 'kpis' },
          kpi(t('dash.revenue30'), money(k.revenue30), ch == null ? '' : `${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(1)}%`, ch >= 0),
          kpi(t('dash.orders'), k.orders30), kpi(t('dash.avgBasket'), money(k.aov30)),
          kpi(t('dash.stockValue'), money(k.stockValue)), kpi(t('dash.lowStock'), k.lowStock), kpi(t('dash.outOfStock'), k.outOfStock)),
        el('h3', {}, t('dash.revenuePerDay')), (() => { const c = el('canvas'); requestAnimationFrame(() => drawBars(c, rev.map((d) => d.total))); return c; })(),
        el('h3', {}, t('dash.topSellers')), renderTable({ columns: [t('col.product'), t('col.units'), t('col.revenue')], rows: top.map((r) => [productName(r), r.units, money(r.revenue)]) }));
    } else if (tab === 'inventory') {
      const q = p.querySelector('input')?.value || '';
      const rows = await api('GET', '/api/products', { query: { q, limit: 100 } });
      const search = p.querySelector('input') || el('input', { placeholder: t('inv.search'), oninput: debounce(refreshPanel, 200) });
      const tbl = renderTable({ columns: [t('col.sku'), t('col.product'), t('col.price'), t('col.stock'), t('col.reorder')], rows: rows.map((r) => [r.sku, lang === 'fr' ? r.nameFr : r.name, money(r.price), r.stock, r.reorderPoint]) });
      [...tbl.tBodies[0].rows].forEach((tr, i) => { tr.className = 'clickable'; if (rows[i].stock <= rows[i].reorderPoint) tr.cells[3].style.color = 'var(--bad)'; tr.onclick = () => send(`${lang === 'fr' ? 'stock de' : 'stock of'} ${rows[i].sku}`); });
      p.replaceChildren(el('div', { class: 'toolbar' }, search), tbl, el('p', { class: 'note' }, t('inv.clickRow')));
      search.placeholder = t('inv.search');
      search.focus(); search.setSelectionRange(q.length, q.length); search.value = q;
    } else if (tab === 'orders') {
      const rows = await api('GET', '/api/orders', { query: { limit: 30 } });
      const tbl = renderTable({ columns: ['#', t('col.date'), t('col.customer'), t('col.total'), t('col.status')], rows: rows.map((o) => [o.id, o.createdAt.slice(0, 10), o.customer || '-', money(o.total), o.status]) });
      [...tbl.tBodies[0].rows].forEach((tr, i) => { tr.className = 'clickable'; tr.onclick = () => send(`${lang === 'fr' ? 'commande' : 'order'} ${rows[i].id}`); });
      p.replaceChildren(tbl);
    } else if (tab === 'reorder') {
      const rows = await api('GET', '/api/reorder');
      const tbl = renderTable({ columns: [t('col.product'), t('col.stock'), t('col.cover'), t('col.qty'), t('col.cost'), t('col.supplier'), t('col.urgency')], rows: rows.map((r) => [productName(r), r.stock, r.daysOfCover ?? '-', r.suggestedQty, money(r.estCost), r.supplier || '-', r.urgency]) });
      p.replaceChildren(tbl, el('p', { class: 'note' }, t('reo.note')));
    } else if (tab === 'faq') {
      const qf = el('input', { placeholder: t('kb.question') }), af = el('textarea', { rows: 3, placeholder: t('kb.answer') });
      p.replaceChildren(
        el('h3', {}, t('kb.teachTitle')),
        el('p', { class: 'note' }, t('kb.teachNote')),
        el('div', { class: 'form-grid' }, qf, af, el('button', { onclick: async () => {
          if (!qf.value.trim() || !af.value.trim()) return;
          await api('POST', '/api/faq', { body: { q: qf.value, a: af.value } });
          addMsg('b', t('chat.learned', { q: qf.value })); qf.value = ''; af.value = '';
        } }, t('kb.add'))),
        el('h3', {}, t('kb.capabilities')), el('p', { class: 'note' }, meta.packs.map((x) => x.name[lang] || x.name.en).join(' · ') + ` · ${meta.faqEntries} FAQ`),
        el('p', { class: 'note' }, meta.intents.map((i) => i.id).join(', ')));
    } else if (tab === 'brain') {
      await renderBrain(p);
    } else if (tab === 'ai') {
      await renderAI(p);
    } else if (tab === 'data') {
      const d = mode === 'local' ? assistant.store.data : null;
      p.replaceChildren(d ? el('div', {}, Object.entries(d).map(([k, v]) => el('details', {}, el('summary', {}, `${k} (${v.length})`), el('pre', {}, JSON.stringify(v.slice(0, 5), null, 1))))) : el('p', { class: 'note' }, t('data.note')));
    }
  } catch (e) { p.replaceChildren(el('p', { class: 'note' }, t('chat.error') + e.message)); }
}
async function renderBrain(p) {
  const m = await api('GET', '/api/memory');
  const sm = m.summary;
  const qf = el('input', { placeholder: t('brain.whenISay'), id: 'tq' }), af = el('input', { placeholder: t('brain.answerHere'), id: 'ta' });
  const file = el('input', { type: 'file', accept: 'application/json', style: 'display:none', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { await api('POST', '/api/memory/import', { body: { data: JSON.parse(await f.text()), merge: true } }); refreshPanel(); addMsg('b', t('brain.imported')); } catch (er) { addMsg('b', t('chat.importError') + er.message); }
  } });
  p.replaceChildren(
    el('p', { class: 'note' }, t('brain.note')),
    el('div', { class: 'kpis' }, kpi(t('brain.taughtAnswers'), sm.taught), kpi(t('brain.phrasings'), sm.examples), kpi(t('brain.corrections'), sm.negatives), kpi(t('brain.aliases'), sm.aliases), kpi(t('brain.facts'), sm.facts)),
    el('h3', {}, t('brain.teach')),
    el('div', { class: 'form-grid' }, qf, af, el('button', { onclick: async () => {
      if (!qf.value.trim() || !af.value.trim()) return;
      await api('POST', '/api/teach', { body: { q: qf.value, a: af.value } });
      addMsg('b', t('chat.learned', { q: qf.value })); refreshPanel();
    } }, t('brain.teachButton'))),
    el('p', { class: 'note' }, t('brain.hint')),
    el('h3', {}, t('brain.taught')),
    m.taught.length ? el('table', {}, el('tbody', {}, m.taught.map((x) => el('tr', {}, el('td', {}, x.q), el('td', {}, x.a), el('td', {}, el('button', { onclick: async () => { await api('POST', '/api/forget', { body: { target: x.q } }); refreshPanel(); } }, '✕')))))) : el('p', { class: 'note' }, '-'),
    el('h3', {}, t('brain.factsTitle')),
    Object.keys(m.facts).length ? el('table', {}, el('tbody', {}, Object.entries(m.facts).map(([k, v]) => el('tr', {}, el('td', {}, k), el('td', {}, typeof v === 'object' ? (v.value ?? JSON.stringify(v)) : String(v)))))) : el('p', { class: 'note' }, '-'),
    el('div', { class: 'toolbar', style: 'margin-top:14px' },
      el('button', { onclick: async () => { const d = await api('GET', '/api/memory/export'); const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })), download: `pilot-${presetName}-memory.json` }); a.click(); } }, t('brain.export')),
      el('button', { onclick: () => file.click() }, t('brain.import')), file,
      el('button', { onclick: async () => { if (confirm(t('brain.confirmErase'))) { await api('DELETE', '/api/memory'); refreshPanel(); } } }, t('brain.clear'))));
}
async function renderAI(p) {
  if (mode === 'remote') {
    const s = await api('GET', '/api/ai');
    p.replaceChildren(el('h3', {}, t('ai.serverTitle')), el('p', { class: 'note' }, s.enabled ? t('ai.serverEnabled', { name: s.name, stats: JSON.stringify(s.stats) }) : t('ai.serverDisabled')));
    return;
  }
  const sel = el('select', { id: 'aimodel' }, MODELS.map((m) => el('option', { value: m.id }, lang === 'fr' ? m.labelFr || m.label : m.label)));
  const bar = el('progress', { max: 100, value: aiState.pct, id: 'aibar', style: aiState.status === 'loading' ? '' : 'display:none' });
  const status = el('p', { class: 'note', id: 'aistatus' }, aiState.msg || '');
  const on = aiState.status === 'ready' && aiLocal?.enabled;
  p.replaceChildren(
    el('p', { class: 'warn' }, t('ai.warn')),
    el('p', { class: 'note' }, t('ai.note')),
    sel, el('div', { class: 'toolbar', style: 'margin-top:8px' },
      el('button', { id: 'aigo', onclick: () => enableAI(sel.value) }, aiState.status === 'ready' ? t('ai.reenable') : t('ai.enable')),
      el('button', { id: 'aioff', onclick: () => { if (aiLocal) aiLocal.enabled = false; assistant.ai = null; localStorage.setItem('pilot:ai', '0'); aiState.status = aiModel ? 'ready' : 'off'; aiState.msg = ''; refreshPanel(); } }, t('ai.turnOff')),
      el('span', { class: 'tag ' + (on ? 'ok' : '') }, on ? t('ai.on') : t('ai.off'))), bar, status);
}
async function enableAI(modelId) {
  if (aiState.status === 'loading') return;
  try {
    if (!aiModel) {
      aiState = { status: 'loading', msg: t('ai.loading'), pct: 0 };
      aiModel = createBrowserModel({ model: modelId, onProgress: (d) => {
        if (d.total) { aiState.pct = Math.round((d.loaded / d.total) * 100); aiState.msg = t('ai.downloading', { file: d.file || '', done: Math.round(d.loaded / 1e6), total: Math.round(d.total / 1e6) }); }
        else aiState.msg = d.status || t('ai.loading');
        if (tab === 'ai') { const b = $('#aibar'); if (b) { b.style.display = ''; b.value = aiState.pct; } const s = $('#aistatus'); if (s) s.textContent = aiState.msg; }
      } });
      refreshPanel();
      const info = await aiModel.ready;
      aiLocal = createLocalAI({ generate: aiModel.generate, name: `browser/${modelId.split('/').pop()}` });
      aiLocal.model = aiModel;
      aiState = { status: 'ready', msg: t('ai.readyOn', { device: info.device, dtype: info.dtype }), pct: 100 };
    }
    aiLocal.enabled = true; assistant.ai = aiLocal; localStorage.setItem('pilot:ai', '1');
    window.__pilotAI = aiLocal;
  } catch (e) { aiModel = null; aiState = { status: 'error', msg: t('ai.failed') + e.message, pct: 0 }; }
  refreshPanel();
}
function kpi(name, value, delta = '', up = true) { return el('div', { class: 'kpi' }, el('span', {}, name), el('b', {}, value), delta ? el('div', { class: up ? 'up' : 'down' }, delta) : null); }
function debounce(fn, ms) { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; }

// ---------- boot ----------
function fillPresets() {
  const sel = $('#preset');
  const current = sel.value;
  sel.replaceChildren(...Object.entries(PRESETS).map(([k, v]) => el('option', { value: k }, v.label[lang] || v.label.en)));
  sel.value = PRESETS[current] ? current : PRESETS[presetName] ? presetName : 'shop';
}
let greetEl = null; // the welcome bubble, so a language switch can retranslate it
/** The greeting is interface, not history: follow the switch while nothing else was said. */
function retranslateGreeting() {
  if (!greetEl || !meta || !greetEl.isConnected) return;
  if ($('#log').children.length !== 1) return;
  greetEl.textContent = t('chat.greeting', { name: meta.name });
}
/** Suggestions are written in the language of the answer that produced them. */
function refreshChips() {
  if (!meta) return;
  if (mode === 'local') setChips(assistant.suggestions(lang));
  else setChips([]); // the server's chips were in the old language; the next answer brings new ones
}
function setLang(l, announce = true, persist = announce) {
  lang = l;
  if (session) { session.lang = l; session.locked = announce ? true : session.locked; }
  if (persist) try { localStorage.setItem('pilot:lang', l); } catch { /* private mode */ }
  document.querySelectorAll('#langseg button').forEach((b) => b.classList.toggle('on', b.dataset.l === l));
  applyStatic();
  fillPresets();
  if (meta) $('#mode').textContent = mode === 'local' ? t('app.modeLocal') : t('app.modeRemote');
  if (meta) { renderTabs(); refreshPanel(); retranslateGreeting(); refreshChips(); }
}
async function start(name, fresh = false) {
  if (mode === 'local') { assistant = loadLocal(name, fresh); session = assistant.newSession(); session.lang = lang; sessions.clear(); meta = await api('GET', '/api/meta'); }
  else meta = await api('GET', '/api/meta');
  $('#biz').textContent = meta.name;
  $('#mode').textContent = mode === 'local' ? t('app.modeLocal') : t('app.modeRemote');
  $('#log').replaceChildren(); sessionId = Math.random().toString(36).slice(2);
  greetEl = addMsg('b', t('chat.greeting', { name: meta.name }));
  const sug = mode === 'local' ? assistant.suggestions(lang) : [];
  setChips(sug);
  renderTabs(); refreshPanel();
}
(async function init() {
  applyStatic();
  fillPresets();
  // Server mode if an API answers on the same origin (not on GitHub Pages).
  try {
    const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 800);
    const r = await fetch(`/api/meta?lang=${lang}`, { signal: ctrl.signal });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) { mode = 'remote'; $('#preset').disabled = true; $('#reset').style.display = 'none'; }
  } catch { /* stay local */ }
  $('#preset').onchange = (e) => { presetName = e.target.value; start(presetName); };
  $('#reset').onclick = () => start(presetName, true);
  $('#form').onsubmit = (e) => { e.preventDefault(); send(); };
  document.querySelectorAll('#langseg button').forEach((b) => (b.onclick = () => setLang(b.dataset.l)));
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) $('#mic').onclick = () => { const r = new SR(); r.lang = lang === 'fr' ? 'fr-FR' : 'en-US'; r.onresult = (e) => { $('#input').value = e.results[0][0].transcript; send(); }; r.start(); };
  else $('#mic').style.display = 'none';
  setLang(lang, false);
  await start($('#preset').value);
  // ?tab=inventory opens a screen directly (handy for sharing and for screenshots)
  const want = qs.get('tab');
  if (want && tabsFor().includes(want)) { tab = want; renderTabs(); refreshPanel(); }
})();
