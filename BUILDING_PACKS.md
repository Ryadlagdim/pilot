# Building your own pack

**English** | [Français](BUILDING_PACKS.fr.md)

Pilot is a small engine plus **packs**. A pack is a plain object:

```js
export const myPack = {
  id: 'garage',
  name: { en: 'Garage', fr: 'Garage' },
  suggestions: { en: ['When is my car ready?'], fr: ['Quand ma voiture est-elle prête ?'] },
  seed(store, now) { store.data.jobs = [{ id: 1, plate: '12345-A-1', status: 'ready' }]; },
  faq: [{ id: 'g.price', q: { en: 'How much is an oil change?', fr: 'Combien coûte une vidange ?' },
          a: { en: 'From 250 MAD.', fr: 'À partir de 250 MAD.' }, tags: ['vidange', 'oil'] }],
  intents: [{
    id: 'garage.status',
    // patterns run on accent-stripped lowercase text, FR and EN in one regex. [regex, weight]
    patterns: [[/(quand|when).*(voiture|car).*(prete|ready)|ma voiture/, 4]],
    handler: async (ctx) => {
      const job = ctx.store.col('jobs')[0];
      return { text: ctx.L(`Your car is ${job.status}.`, `Votre voiture est ${job.status === 'ready' ? 'prête' : 'en cours'}.`) };
    },
  }],
};
```

* `ctx.L(en, fr)` picks the user's language. `ctx.store` holds your data. `ctx.session.last` remembers things between messages.
* Return `{ text, table: {columns, rows}, chart, suggestions }`.
* For anything that changes data, return `{ confirm: { summary, run } }`. The engine asks "yes / no" and only calls `run` after a yes.
* Intent scoring: weights are summed, the best score wins, a score under 2 is ignored. Specific FAQ entries beat weak intent matches.
* No code at all? Use JSON config: `faq` entries, `vars` for `{placeholders}`, and `intents` with `patterns` + `reply` (see `tests/packs.test.js`, "custom config").

Use it:

```js
import { createAssistant } from './src/index.js';
const bot = createAssistant({ config: { name: 'My Garage' }, packs: [myPack, supportPack] });
const session = bot.newSession();
console.log((await bot.handle('quand ma voiture est prête ?', session)).text);
```

Put the pack in `src/packs/`, register it in `src/presets.js`, add tests, done.

## Teaching the understanding layer (examples and vocab)
A pack can add `examples: { 'intent.id': ['phrase one', 'phrase two', ...] }` (seed phrasings, FR and EN; used by the similarity engine, see `src/packs/ecommerce/examples.js`) and `vocab(store)` returning extra words (for example product names) so the typo fixer knows them. Keep a few held-out phrasings in `bench/cases.mjs` (HELDOUT) and do not tune on them.
