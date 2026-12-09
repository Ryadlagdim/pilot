import { createAssistant } from '../src/index.js';
const NOW = new Date('2026-12-08T12:00:00Z');
const preset = process.argv[2];
const a = createAssistant(preset, { now: NOW, clock: () => NOW });
for (const t of process.argv.slice(3)) {
  const s = a.newSession();
  const ctx = a.makeCtx(t, s); a.prepare(ctx);
  const c = a.rank(ctx).slice(0, 4).map((x) => `${x.it.id} s=${x.s.toFixed(2)} rx=${x.rx} sim=${x.sim.toFixed(2)}`);
  const r = await a.handle(t, a.newSession());
  console.log(`${t}\n  fixed: ${ctx.text}\n  ${c.join('\n  ')}\n  => ${r.intent} ${r.text.split('\n')[0].slice(0,60)}`);
}
