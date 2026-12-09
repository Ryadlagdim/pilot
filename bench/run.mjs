// Usage: node bench/run.mjs [path-to-pilot-root] [--json]
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CASES, HELDOUT } from './cases.mjs';
const SET = process.argv.includes('--heldout') ? HELDOUT : CASES;
const root = path.resolve(process.argv[2] || new URL('..', import.meta.url).pathname);
const { createAssistant } = await import(pathToFileURL(path.join(root, 'src/index.js')).href);
const NOW = new Date('2026-12-08T12:00:00Z');
const bots = {};
const bot = (p) => (bots[p] ??= createAssistant(p, { now: NOW, clock: () => NOW }));
const rows = [];
for (const [preset, text, expected] of SET) {
  const a = bot(preset);
  const r = await a.handle(text, a.newSession());
  const got = r.intent || '?';
  const ok = expected === 'faq' ? got === 'faq' : got === expected;
  rows.push({ preset, text, expected, got, ok, reply: (r.text || '').split('\n')[0].slice(0, 90) });
}
const pass = rows.filter((r) => r.ok).length;
if (process.argv.includes('--json')) console.log(JSON.stringify({ pass, total: rows.length, rows }, null, 1));
else {
  for (const r of rows) console.log(`${r.ok ? 'PASS' : 'FAIL'}  [${r.preset}] ${r.text}  -> ${r.got}${r.ok ? '' : `  (wanted ${r.expected})`}`);
  console.log(`\n${pass}/${rows.length} correct`);
}
