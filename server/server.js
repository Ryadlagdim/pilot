// Zero-dependency Node server: REST API + chat + static web UI. Run: node server/server.js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAssistant, PRESETS } from '../src/presets.js';
import { createLLM } from '../src/core/llm.js';
import { handleApi } from '../src/api.js';
import { localAIFromEnv } from '../src/core/localai.js';
import { Memory } from '../src/core/memory.js';
import { tr } from '../src/core/i18n.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

export function buildAssistant(env = process.env) {
  const preset = env.PRESET || 'shop';
  if (!PRESETS[preset]) throw new Error(`Unknown PRESET "${preset}". Options: ${Object.keys(PRESETS).join(', ')}`);
  const dataDir = env.PILOT_DATA || path.join(root, 'data');
  const file = path.join(dataDir, `${preset}.json`);
  let saved = null;
  if (fs.existsSync(file)) saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  let timer = null;
  const onChange = (data) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(data));
      fs.renameSync(file + '.tmp', file);
    }, 300);
  };
  // what Pilot learned lives in its own file, separate from the business data
  const memFile = path.join(dataDir, `${preset}.memory.json`);
  let memData = null;
  if (fs.existsSync(memFile)) memData = JSON.parse(fs.readFileSync(memFile, 'utf8'));
  let memTimer = null;
  const memory = new Memory(memData, (d) => {
    clearTimeout(memTimer);
    memTimer = setTimeout(() => {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(memFile + '.tmp', JSON.stringify(d));
      fs.renameSync(memFile + '.tmp', memFile);
    }, 300);
  });
  const llm = env.LLM_BASE_URL && env.LLM_MODEL ? createLLM({ baseUrl: env.LLM_BASE_URL, model: env.LLM_MODEL, apiKey: env.LLM_API_KEY }) : null;
  const a = createAssistant(preset, { data: saved, onChange, llm, memory, ai: localAIFromEnv(env) });
  if (!saved) onChange(a.store.data);
  return a;
}

/** Language of a request: ?lang=fr wins, then the browser's accept-language, else French. */
function requestLang(url, headers = {}) {
  const q = url.searchParams.get('lang');
  if (q === 'en' || q === 'fr') return q;
  const first = String(headers['accept-language'] || '').split(',')[0].trim().toLowerCase();
  if (first.startsWith('en')) return 'en';
  return 'fr';
}

export function createServer(a, { apiKey = process.env.PILOT_API_KEY || '' } = {}) {
  const sessions = new Map();
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-api-key', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS', ...headers });
      res.end(body);
    };
    if (req.method === 'OPTIONS') return send(204, '');
    if (url.pathname.startsWith('/api/')) {
      const lang = requestLang(url, req.headers);
      const mutating = req.method !== 'GET' && url.pathname !== '/api/chat';
      if (apiKey && (mutating || url.pathname === '/api/chat') && req.headers['x-api-key'] !== apiKey) {
        return send(401, JSON.stringify({ error: tr(lang, 'api.unauthorized'), code: 'unauthorized' }), { 'content-type': 'application/json' });
      }
      let body = {};
      if (req.method !== 'GET') {
        const chunks = [];
        let size = 0;
        for await (const c of req) {
          size += c.length;
          if (size > 1e6) return send(413, JSON.stringify({ error: tr(lang, 'api.bodyTooLarge'), code: 'bodyTooLarge' }), { 'content-type': 'application/json' });
          chunks.push(c);
        }
        try {
          body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        } catch {
          return send(400, JSON.stringify({ error: tr(lang, 'api.badJson'), code: 'badJson' }), { 'content-type': 'application/json' });
        }
      }
      const out = await handleApi(a, { method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), body, sessions, lang });
      return send(out.status, JSON.stringify(out.json), { 'content-type': 'application/json' });
    }
    // static: /src/* from ../src, everything else from ../web
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const base = rel.startsWith('/src/') ? root : path.join(root, 'web');
    const file = path.normalize(path.join(base, rel));
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(404, 'Not found', { 'content-type': 'text/plain' });
    send(200, fs.readFileSync(file), { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = buildAssistant();
  const port = Number(process.env.PORT || 3000);
  createServer(a).listen(port, () => console.log(`Pilot (${a.config.name}) running on http://localhost:${port}`));
}
