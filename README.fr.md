# Pilot

[English](README.md) | **Français**

Un assistant d'entreprise bilingue (français / anglais) que vous adaptez à n'importe quel domaine. Il répond aux questions, va chercher l'information, et (après vous avoir demandé confirmation) modifie les données. Il tourne dans le navigateur ou sur Node, **sans aucune dépendance**, ne coûte rien à l'usage, et dispose d'une couche IA optionnelle.

**Démo en ligne (tout tourne dans votre navigateur) :** https://ryadlagdim.github.io/pilot/

Packs prêts à l'emploi (« métiers » que vous changez dans la démo) :

| Préréglage | Packs | Ce que vous pouvez demander |
|---|---|---|
| `shop` | E-commerce & stock + support | niveaux de stock, ce qui est bas, quoi réapprovisionner (quantités et coût), prévision de demande, meilleures ventes, chiffre d'affaires, stock dormant, analyse ABC, « achetés ensemble », statut d'une commande, changer un statut, ajouter/retirer du stock, créer des bons de commande |
| `clinic` | Rendez-vous + FAQ | créneaux libres, réserver / annuler, mes rendez-vous, assurance, tarifs |
| `school` | Emploi du temps + échéances + FAQ | cours de demain, qui enseigne X, échéances |
| `support` | FAQ + tickets | horaires, retours, ouvrir / consulter un ticket, parler à un humain |

Exemples (FR ou EN, la langue est détectée à chaque message ; `/fr` et `/en` la forcent) :

```
stock de souris sans fil           stock of wireless mouse
que dois-je réapprovisionner ?     what should I reorder?
prévision casque bluetooth 7 jours forecast usb-c cable for 30 days
ajoute 50 unités de tapis de yoga  mark order 1050 as shipped
produits à moins de 100            chiffre d'affaires cette semaine
```

## Langues

Tout est disponible en français et en anglais : l'interface, les messages de l'assistant, les erreurs de l'API et cette documentation.

- **Interface** : bouton **EN / FR** dans l'en-tête. Au premier chargement, Pilot suit la langue du navigateur et répond en français s'il ne peut pas la déterminer. Le choix est mémorisé (`localStorage`) et `?lang=fr` (ou `?lang=en`) dans l'URL le force.
- **Assistant** : la langue est détectée à chaque message ; « /fr », « /en », « parle français » ou « réponds toujours en anglais » la fixent. Une préférence de langue enregistrée dans la mémoire du bot est respectée.
- **API** : `?lang=fr` sur l'URL, l'en-tête `Accept-Language`, ou `"lang": "fr"` dans le corps de `/api/chat`. Les erreurs (`{"error": "..."}`) reviennent traduites.
- **Nombreux détails** : montants au format du lecteur (« 1 234 MAD » en français), statuts de commande, urgences et statuts de ticket traduits.

## Lancer

Node 18+ suffit (aucun `npm install`).

```bash
git clone https://github.com/Ryadlagdim/pilot && cd pilot
npm test                     # 122 tests
npm start                    # http://localhost:3000  (tableau de bord + chat + API REST)
PRESET=clinic npm start      # un autre métier
npm run cli                  # chat dans le terminal
docker build -t pilot . && docker run -p 3000:3000 -v pilot-data:/data pilot
```

Copiez `.env.example` pour les options (port, clé d'API, dossier de données, couche IA). Les données sont enregistrées en JSON dans `data/`.

## Comment c'est fait

```
src/core      moteur (score des intentions, langue, confirmations, sessions), base BM25, LLM optionnel, catalogue bilingue (i18n.js)
src/packs     ecommerce/, support, appointments, school  (chacun = intentions + données de démo + FAQ)
src/api.js    routeur REST (utilisé par le serveur ET par la démo dans le navigateur)
web/          interface (tableau de bord + chat, saisie vocale si le navigateur le permet)
server/       serveur Node sans dépendance
```

* **Adapter sans code :** ajoutez des entrées de FAQ, des `{variables}` et des intentions personnalisées dans un fichier de configuration JSON (l'onglet « Connaissances » de la démo apprend une nouvelle réponse en direct).
* **Adapter avec du code :** écrivez un pack, voir [BUILDING_PACKS.fr.md](BUILDING_PACKS.fr.md).
* **Sécurité :** tout ce qui modifie les données demande d'abord « oui / non ». Le stock ne devient jamais négatif, une commande est tout ou rien, annuler une commande remet les articles en stock, et les écritures API peuvent exiger `X-API-Key`.
* **Prévisions :** lissage exponentiel x motif hebdomadaire x tendance amortie. Quantité de réapprovisionnement = prévision sur (délai fournisseur + 7 jours) + stock de sécurité (1,65 x écart-type de la demande x racine du délai) - stock - ce qui est déjà en commande, arrondi à la quantité minimale de commande.

## Apprentissage (round 2)

Pilot apprend de vous, sans modèle et sans coût :

- **Enseigner :** « quand je dis X réponds Y », « X veut dire Y », « c'est faux, il faut répondre ... », « non, je voulais ... », « retiens que mon fournisseur est Atlas », « oublie ... ». L'anglais fonctionne aussi.
- **Retour :** les 👍/👎 sous chaque réponse ajustent le score des intentions ; un 👎 suivi d'une correction apprend la formulation.
- **Compréhension :** TF-IDF sur des mots normalisés par concept, bigrammes et trigrammes de caractères, correcteur de fautes, et une question de clarification quand deux réponses sont proches. Les noms de produits sont masqués avant le calcul.
- **Persistance :** la démo navigateur utilise `localStorage` (`pilot:<preset>:memory`) ; le serveur écrit `<PILOT_DATA>/<preset>.memory.json`. Exporter / Importer / Tout effacer dans l'onglet Cerveau, ou `GET /api/memory/export`, `POST /api/memory/import`, `DELETE /api/memory`. Les données métier ne font jamais partie du fichier de mémoire.
- Points d'entrée : `POST /api/feedback`, `POST /api/teach`, `GET /api/memory`, `POST /api/forget`, `GET /api/ai`.
- Mesuré : `node bench/run.mjs .` (jeu de développement 38/96 → 90/96) et `node bench/run.mjs . --heldout` (20/48 → 30/48). Voir `bench/BEFORE_AFTER.md`. Le jeu de développement a servi au réglage ; le jeu tenu à l'écart n'a pas été utilisé, donc environ 63 % est le chiffre honnête sur des formulations nouvelles.

## Mini IA locale (optionnelle, désactivée par défaut)

Le moteur de règles reste le chemin rapide. Seulement quand rien ne correspond, un petit modèle local peut (1) choisir parmi les quelques intentions en lecture seule que le moteur de similarité trouve plausibles (ou aucune), puis le gestionnaire s'exécute sur les vraies données, ou (2) reformuler une réponse de la FAQ à partir de ce texte uniquement. Les réponses de stock, commandes et prix viennent toujours des outils ; tout nombre écrit par le modèle qui n'est pas dans son texte source est supprimé. Les intentions qui modifient les données ne sont jamais proposées. Une réponse routée par le modèle est étiquetée « Je pense que vous demandez : ... ».

- **Navigateur** (onglet IA locale) : transformers.js 3.8.1 (Apache-2.0) depuis jsDelivr ; WebGPU si le GPU gère shader-f16, sinon WASM. Téléchargement à la demande, mis en cache par le navigateur, activation/désactivation.
  - `HuggingFaceTB/SmolLM2-360M-Instruct` (Apache-2.0, ~365 Mo int8). Surtout anglais.
  - `onnx-community/Qwen2.5-0.5B-Instruct` (Apache-2.0, ~490-510 Mo, meilleur en français). Demande 3 Go de RAM libres ; il a fait planter la machine de test de 2 Go en WASM.
- **Node/Docker** : `LOCAL_MODEL=ollama:qwen2.5:0.5b` (Ollama, URL par défaut http://localhost:11434) ou `LOCAL_MODEL=llamacpp` avec `LOCAL_MODEL_URL=http://localhost:8080/v1`. Testé avec des simulacres uniquement.
- **Mesuré honnêtement** (Chrome sans interface, 1 CPU, WASM, SmolLM2-360M) : chargement en ~17 s après téléchargement, 2 à 5 s par réponse. La qualité est faible : sur 3 formulations inédites, 1 a été routée correctement (« do I need to order more stuff » vers le réapprovisionnement) et 2 à tort. À voir comme une démonstration de la plomberie ; pour un usage réel, utilisez Ollama avec un modèle plus gros (3B+).

### Couche LLM distante optionnelle

Désactivée par défaut. Réglez `LLM_BASE_URL` et `LLM_MODEL` (tout serveur compatible OpenAI, par exemple un Ollama local : gratuit). Elle n'est appelée que si aucune intention ni FAQ ne correspond, et ne peut faire que des requêtes en lecture seule et consulter la FAQ, jamais modifier les données. L'assistant fonctionne sans elle.

### API REST

`GET /api/kpis, /api/products, /api/orders, /api/reorder, /api/products/:id/forecast, /api/analytics/{top,revenue,dead-stock,abc}`, `POST /api/chat, /api/orders, /api/products/:id/adjust, /api/orders/:id/status, /api/purchase-orders, /api/faq`.

## Limites assumées

* La compréhension est basée sur des règles (motifs + correspondance floue des produits), pas sur un modèle de langue. C'est rapide, gratuit, privé et prévisible, mais les formulations inhabituelles tombent sur « je n'ai pas compris » sauf si vous ajoutez la couche IA optionnelle ou un motif.
* Les données de démo sont générées. La démo GitHub Pages n'a pas de serveur : les changements restent dans votre navigateur (utilisez Réinitialiser pour repartir de zéro).
* L'arabe n'est pas encore pris en charge (français et anglais oui).
* Stockage JSON mono-processus : parfait pour une petite boutique ou une démo ; passez à une vraie base de données avant une charge sérieuse ou de nombreux utilisateurs. Pas encore de comptes utilisateurs.

Licence MIT.
