# Écrire son propre pack

[English](BUILDING_PACKS.md) | **Français**

Pilot est un petit moteur plus des **packs**. Un pack est un simple objet :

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
    // les motifs s'appliquent au texte en minuscules sans accents, FR et EN dans une seule regex. [regex, poids]
    patterns: [[/(quand|when).*(voiture|car).*(prete|ready)|ma voiture/, 4]],
    handler: async (ctx) => {
      const job = ctx.store.col('jobs')[0];
      return { text: ctx.L(`Your car is ${job.status}.`, `Votre voiture est ${job.status === 'ready' ? 'prête' : 'en cours'}.`) };
    },
  }],
};
```

* `ctx.L(en, fr)` choisit la langue de l'utilisateur. `ctx.store` contient vos données. `ctx.session.last` retient des informations entre deux messages.
* Renvoyez `{ text, table: {columns, rows}, chart, suggestions }`.
* Pour tout ce qui modifie les données, renvoyez `{ confirm: { summary, run } }`. Le moteur demande « oui / non » et n'appelle `run` qu'après un oui.
* Score des intentions : les poids s'additionnent, le meilleur score gagne, un score sous 2 est ignoré. Une entrée de FAQ précise bat une intention faible.
* Pas envie de code ? Utilisez la configuration JSON : entrées `faq`, `vars` pour les `{variables}`, et `intents` avec `patterns` + `reply` (voir `tests/packs.test.js`, « custom config »).

Utilisation :

```js
import { createAssistant } from './src/index.js';
const bot = createAssistant({ config: { name: 'My Garage' }, packs: [myPack, supportPack] });
const session = bot.newSession();
console.log((await bot.handle('quand ma voiture est prête ?', session)).text);
```

Placez le pack dans `src/packs/`, déclarez-le dans `src/presets.js`, ajoutez des tests, c'est fini.

## Enseigner la couche de compréhension (exemples et vocabulaire)

Un pack peut ajouter `examples: { 'intent.id': ['première phrase', 'deuxième phrase', ...] }` (phrases de départ, FR et EN ; utilisées par le moteur de similarité, voir `src/packs/ecommerce/examples.js`) et `vocab(store)` qui renvoie des mots supplémentaires (par exemple les noms de produits) pour que le correcteur de fautes les connaisse. Gardez quelques formulations tenues à l'écart dans `bench/cases.mjs` (HELDOUT) et ne les utilisez pas pour le réglage.

## Textes et traductions

Tout mot visible (interface, erreurs de l'API, libellés de statuts) vit dans `src/core/i18n.js`, en anglais et en français. Dans un pack, utilisez `ctx.L(en, fr)` pour les réponses ; les données bilingues suivent la convention `{ en, fr }` (`name`, `q`, `a`, `suggestions`). Un pack sans version française fonctionne, mais l'utilisateur verra de l'anglais : ajoutez toujours les deux.
