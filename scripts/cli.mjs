// Terminal chat: node scripts/cli.mjs [shop|clinic|school|support]
import readline from 'node:readline';
import { createAssistant, PRESETS } from '../src/presets.js';
const name = process.argv[2] || 'shop';
if (!PRESETS[name]) { console.error('Presets:', Object.keys(PRESETS).join(', ')); process.exit(1); }
const a = createAssistant(name);
const s = a.newSession();
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
console.log(`${a.config.name} - type a question (FR or EN), Ctrl+C to quit.`);
rl.prompt();
for await (const line of rl) {
  const r = await a.handle(line, s);
  console.log(r.text);
  if (r.table) { console.log(r.table.columns.join(' | ')); r.table.rows.forEach((row) => console.log(row.join(' | '))); }
  rl.prompt();
}
