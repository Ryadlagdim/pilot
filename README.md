# Pilot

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

## Run it

Needs Node 18+ (nothing to `npm install`).

```bash
git clone https://github.com/Ryadlagdim/pilot && cd pilot
npm test                     # 82 tests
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

### Optional AI layer
Off by default. Set `LLM_BASE_URL` and `LLM_MODEL` (any OpenAI-compatible server, for example a local Ollama: free). It is only called when no intent or FAQ matched, and it can only call read-only queries and the FAQ, never change data. The assistant works without it.

### REST API
`GET /api/kpis, /api/products, /api/orders, /api/reorder, /api/products/:id/forecast, /api/analytics/{top,revenue,dead-stock,abc}`, `POST /api/chat, /api/orders, /api/products/:id/adjust, /api/orders/:id/status, /api/purchase-orders, /api/faq`.

## Honest limits

* Understanding is rule-based (patterns + fuzzy product matching), not a language model. It is fast, free, private and predictable, but unusual phrasings fall back to "I did not understand" unless you add the optional AI layer or a pattern.
* Demo data is generated. The GitHub Pages demo has no server: changes are saved only in your browser (use Reset to restart).
* Arabic is not supported yet (French and English are).
* Single-process JSON storage: fine for a small shop or a demo; use a real database before putting serious load or many users on it. No user accounts yet.

MIT license.
