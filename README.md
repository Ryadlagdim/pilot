# Pilot

**English** | [Français](README.fr.md)

A bilingual (French / English) business assistant you can adapt to any domain. It answers questions, looks things up, and (after asking you to confirm) changes data. It runs in the browser or on Node, has **no dependencies**, costs nothing to run, and has an optional AI layer.

**Live demo (runs entirely in your browser):** https://ryadlagdim.github.io/pilot/

Ready-made packs ("businesses" you can switch in the demo):

| Preset | Packs | What you can ask |
|---|---|---|
| `shop` | E-commerce & stock + support | stock levels, what is low, what to reorder (with quantities and cost), demand forecast, best sellers, revenue, dead stock, ABC analysis, "bought together", order status, change order status, add/remove stock, create purchase orders |
| `clinic` | Appointments + FAQ | free slots, book / cancel, my appointments, insurance, prices |
| `school` | Timetable + deadlines + FAQ | classes tomorrow, who teaches X, deadlines |
| `support` | FAQ + tickets | opening hours, returns, open / check a ticket, talk to a human |

Examples (EN or FR, it detects the language per message; `/fr` and `/en` force one):

```
stock of wireless mouse            combien de souris sans fil avons-nous ?
what should I reorder?             que dois-je réapprovisionner ?
forecast usb-c cable for 30 days   prévision casque bluetooth sur 7 jours
mark order 1050 as shipped         ajoute 50 unités de tapis de yoga
products under 100                 chiffre d'affaires cette semaine
```

## Languages

Everything is available in French and English: the interface, the assistant's messages, API errors and this documentation.

* **Interface**: an **EN / FR** button in the header. Pilot opens **in French for every visitor**, whatever the browser language; **EN** is an explicit choice. The choice is remembered (`localStorage`) and `?lang=en` (or `?lang=fr`) in the URL forces it. Answers follow the language of the question when it is clear, French otherwise.
* **Assistant**: the language is detected on every message; "/fr", "/en", "parle français" or "réponds toujours en anglais" pin it. A language preference saved in the bot's memory wins.
* **API**: `?lang=fr` on the URL, the `Accept-Language` header, or `"lang": "fr"` in a `/api/chat` body. Errors (`{"error": "..."}`) come back translated.
* Every visible word lives in `src/core/i18n.js` (UI labels, API errors, order status, urgency), so a screen cannot stay half translated. Money follows the reader's format ("1 234 MAD" in French).

## Run it

Needs Node 18+ (nothing to `npm install`).

```bash
git clone https://github.com/Ryadlagdim/pilot && cd pilot
npm test                     # 122 tests
npm start                    # http://localhost:3000  (dashboard + chat + REST API)
PRESET=clinic npm start      # another business
npm run cli                  # chat in the terminal
docker build -t pilot . && docker run -p 3000:3000 -v pilot-data:/data pilot
```

Copy `.env.example` for options (port, API key, data folder, AI layer). Data is saved as JSON in `data/`.

## How it works

```
src/core      engine (intent scoring, language, confirmations, sessions), BM25 knowledge base, optional LLM
src/packs     ecommerce/, support, appointments, school  (each = intents + optional demo data + FAQ)
src/api.js    REST router (used by the server AND by the in-browser demo)
web/          UI (dashboard + chat, voice input where the browser supports it)
server/       zero-dependency Node server
```

* **Adapt it without code:** add FAQ entries, `{placeholders}` and custom intents in a JSON config (the demo's "Knowledge" tab teaches the bot a new answer live).
* **Adapt it with code:** write a pack, see [BUILDING_PACKS.md](BUILDING_PACKS.md).
* **Safety:** anything that changes data asks "yes / no" first. Stock can never go negative, orders are all-or-nothing, cancelling an order restores stock, API writes can require `X-API-Key`.
* **Forecasting:** exponential smoothing x weekday pattern x damped trend. Reorder quantity = forecast over (supplier lead time + 7 days) + safety stock (1.65 x demand deviation x sqrt(lead time)) - stock - stock already on order, rounded up to the minimum order quantity.

## Learning (round 2)
Pilot learns from you, with no model and no cost:
- **Teach**: "when I say X answer Y", "X means Y", "that's wrong, it should be ...", "no, I meant ...", "remember that my supplier is Atlas", "forget ...". French works too.
- **Feedback**: 👍/👎 under every answer adjusts intent scoring; a 👎 plus a correction teaches the phrasing.
- **Understanding**: TF-IDF over concept-normalised words, bigrams and character trigrams, a typo fixer, and a clarifying question when two answers are close. Names of products are masked before scoring.
- **Persistence**: browser demo uses localStorage (`pilot:<preset>:memory`); the server writes `<PILOT_DATA>/<preset>.memory.json`. Export/Import/Clear in the Brain tab or `GET /api/memory/export`, `POST /api/memory/import`, `DELETE /api/memory`. Business data is never part of the memory file.
- Endpoints: `POST /api/feedback`, `POST /api/teach`, `GET /api/memory`, `POST /api/forget`, `GET /api/ai`.
- Measured: `node bench/run.mjs .` (dev set 38/96 to 90/96) and `node bench/run.mjs . --heldout` (20/48 to 30/48). See `bench/BEFORE_AFTER.md`. The dev set was tuned on; the held-out set was not, so about 63% is the honest number on fresh phrasings.

## Mini local AI (optional, off by default)
The rule engine stays the fast path. Only when nothing matches, a small local model may (1) choose among the few read-only intents the similarity engine finds plausible (or none), then the handler runs on real data, or (2) rephrase a FAQ/KB answer from that text only. Stock, order and price answers always come from the tools; any number the model writes that is not in its source text is dropped. Mutating intents are never offered. Model-routed answers are labelled "My guess is you are asking: ...".
- **Browser** (Local AI tab): transformers.js 3.8.1 (Apache-2.0) from jsDelivr; WebGPU if the GPU has shader-f16, else WASM. Download on demand, cached by the browser, toggle on/off.
  - `HuggingFaceTB/SmolLM2-360M-Instruct` (Apache-2.0, ~365 MB int8). Mostly English.
  - `onnx-community/Qwen2.5-0.5B-Instruct` (Apache-2.0, ~490-510 MB, better French). Needs 3+ GB free RAM; it crashed the 2 GB test machine in WASM.
- **Node/Docker**: `LOCAL_MODEL=ollama:qwen2.5:0.5b` (Ollama, default URL http://localhost:11434) or `LOCAL_MODEL=llamacpp` with `LOCAL_MODEL_URL=http://localhost:8080/v1`. Tested with mocks only.
- **Measured honestly** (headless Chrome, 1 CPU, WASM, SmolLM2-360M): loads in ~17 s once downloaded, 2 to 5 s per answer. Quality is weak: on 3 unseen phrasings it routed 1 correctly ("do I need to order more stuff" to reorder) and 2 wrongly. Treat it as a demo of the plumbing; use Ollama with a larger model (3B+) for real use.

### Optional cloud/remote LLM layer
Off by default. Set `LLM_BASE_URL` and `LLM_MODEL` (any OpenAI-compatible server, for example a local Ollama: free). It is only called when no intent or FAQ matched, and it can only call read-only queries and the FAQ, never change data. The assistant works without it.

### REST API
`GET /api/kpis, /api/products, /api/orders, /api/reorder, /api/products/:id/forecast, /api/analytics/{top,revenue,dead-stock,abc}`, `POST /api/chat, /api/orders, /api/products/:id/adjust, /api/orders/:id/status, /api/purchase-orders, /api/faq`.

## Honest limits

* Understanding is rule-based (patterns + fuzzy product matching), not a language model. It is fast, free, private and predictable, but unusual phrasings fall back to "I did not understand" unless you add the optional AI layer or a pattern.
* Demo data is generated. The GitHub Pages demo has no server: changes are saved only in your browser (use Reset to restart).
* Arabic is not supported yet (French and English are).
* Single-process JSON storage: fine for a small shop or a demo; use a real database before putting serious load or many users on it. No user accounts yet.

MIT license.
