// Terminal chat: node scripts/cli.mjs [shop|clinic|school|support] [--lang=en|fr]
// French by default (the demo's language), English with --lang=en or PILOT_LANG=en.
import readline from 'node:readline';
import { createAssistant, PRESETS } from '../src/presets.js';

const args = process.argv.slice(2);
const flag = args.find((a) => a.startsWith('--lang='));
const name = args.find((a) => !a.startsWith('--')) || 'shop';
const lang = (flag ? flag.split('=')[1] : process.env.PILOT_LANG) === 'en' ? 'en' : 'fr';
if (!PRESETS[name]) { console.error('Presets:', Object.keys(PRESETS).join(', ')); process.exit(1); }
const a = createAssistant(name);
const s = a.newSession();
s.lang = lang;
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: '> ' });
console.log(`${a.config.name} - ${lang === 'fr' ? 'posez votre question (FR ou EN), Ctrl+C pour quitter.' : 'type a question (FR or EN), Ctrl+C to quit.'}`);
rl.prompt();
for await (const line of rl) {
  const r = await a.handle(line, s);
  console.log(r.text);
  if (r.table) { console.log(r.table.columns.join(' | ')); r.table.rows.forEach((row) => console.log(row.join(' | '))); }
  rl.prompt();
}
