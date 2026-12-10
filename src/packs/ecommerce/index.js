// E-commerce & inventory pack: natural-language access to stock, orders, forecasts, reorders.
import { norm, tokenize, nameMatch, numbers, period, fmtMoney, contentTokens, tokenSim } from '../../core/text.js';
import { ecommerceExamples } from './examples.js';
import * as L from './logic.js';
import { seedEcommerce } from './seed.js';
import { label as lab } from '../../core/i18n.js';

const CAT_ALIASES = {
  electronics: 'Electronics', electronique: 'Electronics', electronic: 'Electronics', tech: 'Electronics',
  home: 'Home', maison: 'Home', deco: 'Home', fashion: 'Fashion', mode: 'Fashion', vetements: 'Fashion', clothes: 'Fashion',
  beauty: 'Beauty', beaute: 'Beauty', cosmetics: 'Beauty', sports: 'Sports', sport: 'Sports',
  stationery: 'Stationery', papeterie: 'Stationery', fournitures: 'Stationery',
};

const pname = (ctx, p) => (ctx.lang === 'fr' && p.nameFr ? p.nameFr : p.name);
/** A row that carries both product names (reorder, top sellers, recommendations...). */
const rname = (ctx, r) => (ctx.lang === 'fr' ? r.nameFr || r.name : r.name);
const money = (ctx, n) => fmtMoney(n, ctx.config.currency || 'MAD', ctx.lang);
const R = (store) => store.col('products');

/** Find products mentioned in the text. Returns {product} | {ambiguous:[...]} | {} */
export function resolveProduct(ctx, text = ctx.text) {
  const products = R(ctx.store).filter((p) => p.active !== false);
  const n = norm(text);
  const qt = tokenize(text);
  const bySku = products.find((p) => n.includes(p.sku.toLowerCase()));
  if (bySku) return { product: bySku };
  // document frequency of name tokens => only rare tokens can identify a product alone
  const df = new Map();
  for (const p of products) for (const t of new Set([...contentTokens(p.name), ...contentTokens(p.nameFr || '')])) df.set(t, (df.get(t) || 0) + 1);
  const cands = [];
  for (const p of products) {
    const a = nameMatch(qt, p.name), b = nameMatch(qt, p.nameFr || '');
    const best = a.score >= b.score ? a : b;
    if (!best.matched) continue;
    // at least one matched token must be fairly distinctive
    let distinctive = false;
    for (const t of new Set([...contentTokens(p.name), ...contentTokens(p.nameFr || '')])) {
      if ((df.get(t) || 99) <= 3 && qt.some((q) => tokenSim(q, t) > 0)) distinctive = true;
    }
    if (!distinctive) continue;
    cands.push({ p, score: best.score, matched: best.matched });
  }
  if (!cands.length) return {};
  cands.sort((x, y) => y.score - x.score || y.matched - x.matched);
  const [first, second] = cands;
  if (first.score >= 0.99 || !second || first.score - second.score > 0.3) return { product: first.p };
  return { ambiguous: cands.slice(0, 4).map((c) => c.p) };
}

function needProduct(ctx, { allowLast = true } = {}) {
  const r = resolveProduct(ctx);
  if (r.product) {
    ctx.session.last.productId = r.product.id;
    return { product: r.product };
  }
  if (r.ambiguous) {
    return {
      reply: {
        text: ctx.L('Which one do you mean?', 'Lequel voulez-vous dire ?') + '\n' + r.ambiguous.map((p) => `• ${pname(ctx, p)} (${p.sku})`).join('\n'),
        suggestions: r.ambiguous.map((p) => pname(ctx, p)),
      },
    };
  }
  const pron = /\b(it|its|this|that|celui|ce produit|cet article|ca|en)\b/.test(ctx.norm);
  if (allowLast && ctx.session.last.productId && (pron || tokenize(ctx.text).length <= 4)) {
    const p = ctx.store.get('products', ctx.session.last.productId);
    if (p) return { product: p };
  }
  return { reply: { text: ctx.L('Which product? Give me a name or a SKU (for example EL-001).', 'Quel produit ? Donnez-moi un nom ou une référence (par exemple EL-001).') } };
}

const stockFlag = (ctx, p) =>
  p.stock <= 0 ? ctx.L('OUT OF STOCK', 'EN RUPTURE') : p.stock <= p.reorderPoint ? ctx.L('low', 'bas') : 'ok';

const table = (columns, rows) => ({ table: { columns, rows } });

export const ecommercePack = {
  id: 'ecommerce',
  examples: ecommerceExamples,
  vocab: (store) => store.col('products').flatMap((p) => [p.name, p.nameFr || '', p.category]),
  name: { en: 'E-commerce & stock', fr: 'E-commerce & stock' },
  suggestions: {
    en: ['What is low on stock?', 'What should I reorder?', 'Best sellers this month', 'Revenue this week', 'Forecast wireless mouse'],
    fr: ['Qu\'est-ce qui est bas en stock ?', 'Que dois-je réapprovisionner ?', 'Meilleures ventes ce mois', 'Chiffre d\'affaires cette semaine', 'Prévision souris sans fil'],
  },
  seed: seedEcommerce,
  fallback: async (ctx) => {
    // A bare product name: show it.
    const r = resolveProduct(ctx);
    if ((r.product || r.ambiguous) && ctx.tokens.length <= 5) return stockHandler(ctx);
    return null;
  },
  intents: [
    {
      id: 'ecom.help',
      patterns: [[/\b(aide|help|que peux.tu|what can you|fonctionnalites|capabilities|que sais.tu)\b/, 3]],
      handler: async (ctx) => ({
        text: ctx.L(
          'I can help with stock, orders and sales. Examples:\n• "stock of wireless mouse"\n• "what is low on stock?" / "what should I reorder?"\n• "forecast USB-C cable for 30 days"\n• "order 1042" / "mark order 1042 as shipped"\n• "add 50 units of yoga mat"\n• "best sellers this month", "revenue this week", "dead stock"\n• "what goes with the keyboard?"\n• "products under 100"\nSay "/fr" or "/en" to switch language.',
          'Je peux aider pour le stock, les commandes et les ventes. Exemples :\n• « stock de souris sans fil »\n• « qu\'est-ce qui est bas ? » / « que dois-je réapprovisionner ? »\n• « prévision câble USB-C sur 30 jours »\n• « commande 1042 » / « marque la commande 1042 comme expédiée »\n• « ajoute 50 unités de tapis de yoga »\n• « meilleures ventes ce mois », « chiffre d\'affaires cette semaine », « stock dormant »\n• « qu\'est-ce qui va avec le clavier ? »\n• « produits à moins de 100 »\nDites « /fr » ou « /en » pour changer de langue.'
        ),
        suggestions: ctx.assistant.suggestions(ctx.lang),
      }),
    },
    {
      id: 'ecom.summary',
      patterns: [[/(stock|inventory|inventaire) value|valeur (du|de l.) (stock|inventaire)/, 4], [/\b(resume|summary|overview|kpis?|dashboard|bilan|situation|tableau de bord|etat (du|de la) (stock|boutique|magasin)|how.?s (the )?(shop|store|business)|comment (va|vont))\b/, 3]],
      handler: async (ctx) => {
        const k = L.kpis(ctx.store, ctx.now);
        const ch = k.revenueChangePct == null ? '' : ` (${k.revenueChangePct >= 0 ? '+' : ''}${k.revenueChangePct.toFixed(1)}% ${ctx.L('vs previous 30 days', 'vs 30 jours précédents')})`;
        return {
          text: ctx.L(
            `Last 30 days: ${money(ctx, k.revenue30)} from ${k.orders30} orders (avg ${money(ctx, k.aov30)})${ch}.\nStock value: ${money(ctx, k.stockValue)} across ${k.products} products. ${k.outOfStock} out of stock, ${k.lowStock} low. ${k.openOrders} orders waiting to ship.`,
            `30 derniers jours : ${money(ctx, k.revenue30)} pour ${k.orders30} commandes (panier moyen ${money(ctx, k.aov30)})${ch}.\nValeur du stock : ${money(ctx, k.stockValue)} sur ${k.products} produits. ${k.outOfStock} en rupture, ${k.lowStock} bas. ${k.openOrders} commandes à expédier.`
          ),
          data: k,
        };
      },
    },
    {
      id: 'ecom.low_stock',
      patterns: [[/qu.?est.?ce qui (est|sont) (bas|faible|presque)|what.?s (low|running)|what is (low|running)|which (products|items) are (low|running)/, 4], [/\b(bas|faible|faibles|low|short)\b.*\b(stock|inventaire|produits?|products?|items?)\b|\b(stock|inventaire|produits?|products?)\b.*\b(bas|faible|low|short)\b/, 3], [/(stock (bas|faible|critique|low)|low (on )?stock|low inventory|rupture|running (low|out)|out of stock|sold out|epuis|presque (vide|plus)|manque|alertes?|alerts?|stock insuffisant|a court)/, 3]],
      handler: async (ctx) => {
        const rows = L.listProducts(ctx.store, { lowOnly: true, limit: 50 }).sort((a, b) => a.stock - b.stock);
        if (!rows.length) return { text: ctx.L('Nothing is below its reorder point. 👍', 'Rien n\'est sous son seuil de réapprovisionnement. 👍') };
        const out = rows.filter((p) => p.stock <= 0).length;
        return {
          text: ctx.L(`${rows.length} products are at or below their reorder point (${out} out of stock).`, `${rows.length} produits sont au seuil de réapprovisionnement ou en dessous (${out} en rupture).`),
          ...table([ctx.L('Product', 'Produit'), 'SKU', 'Stock', ctx.L('Reorder at', 'Seuil')], rows.map((p) => [pname(ctx, p), p.sku, p.stock, p.reorderPoint])),
          suggestions: [ctx.L('What should I reorder?', 'Que dois-je réapprovisionner ?')],
        };
      },
    },
    {
      id: 'ecom.reorder',
      patterns: [[/(reappro|restock|re-?order|a commander|que (dois|faut)[- ]?(je|il)|what (should|do) i (order|buy|restock)|purchase suggestion|commander quoi|quoi commander|besoin de commander|suggestions? d.achat)/, 4]],
      handler: async (ctx) => {
        let rows = L.reorderSuggestions(ctx.store, ctx.now);
        const one = resolveProduct(ctx);
        if (one.product) {
          rows = rows.filter((r) => r.productId === one.product.id);
          if (!rows.length) return { text: ctx.L(`${pname(ctx, one.product)}: no reorder needed (${one.product.stock} in stock).`, `${pname(ctx, one.product)} : pas de réapprovisionnement nécessaire (${one.product.stock} en stock).`) };
        }
        if (!rows.length) return { text: ctx.L('No reorder needed right now.', 'Aucun réapprovisionnement nécessaire pour le moment.') };
        const cost = rows.reduce((s, r) => s + r.estCost, 0);
        const crit = rows.filter((r) => r.urgency === 'critical').length;
        return {
          text: ctx.L(
            `${rows.length} products need a reorder (${crit} critical). Total estimated cost ${money(ctx, cost)}. Quantities cover lead time + 7 days plus safety stock, minus what is already on order.`,
            `${rows.length} produits à réapprovisionner (${crit} critiques). Coût estimé total ${money(ctx, cost)}. Les quantités couvrent le délai fournisseur + 7 jours plus un stock de sécurité, moins ce qui est déjà commandé.`
          ),
          ...table(
            [ctx.L('Product', 'Produit'), 'Stock', ctx.L('Cover (d)', 'Couv. (j)'), ctx.L('Order qty', 'Qté'), ctx.L('Cost', 'Coût'), ctx.L('Urgency', 'Urgence')],
            rows.map((r) => [rname(ctx, r), r.stock, r.daysOfCover ?? '-', r.suggestedQty, money(ctx, r.estCost), lab(ctx.lang, r.urgency)])
          ),
          data: rows,
          suggestions: [ctx.L('Create purchase orders', 'Créer les bons de commande')],
        };
      },
    },
    {
      id: 'ecom.create_po',
      confirm: true,
      patterns: [[/(cree|creer|create|generate|genere|passe|place|make|fais)[^.]*(bons? de commande|purchase orders?|\bpos?\b|commandes? fournisseurs?)/, 5]],
      handler: async (ctx) => {
        const rows = L.reorderSuggestions(ctx.store, ctx.now).filter((r) => r.supplierId && (r.urgency === 'critical' || r.urgency === 'high'));
        if (!rows.length) return { text: ctx.L('Nothing urgent to order.', 'Rien d\'urgent à commander.') };
        const bySup = new Map();
        for (const r of rows) bySup.set(r.supplierId, [...(bySup.get(r.supplierId) || []), r]);
        const cost = rows.reduce((s, r) => s + r.estCost, 0);
        return {
          confirm: {
            summary: ctx.L(
              `I will create ${bySup.size} purchase order(s) for ${rows.length} critical/high products, about ${money(ctx, cost)}. Nothing is sent to suppliers; they are saved as open orders.`,
              `Je vais créer ${bySup.size} bon(s) de commande pour ${rows.length} produits critiques/urgents, environ ${money(ctx, cost)}. Rien n'est envoyé aux fournisseurs ; ils sont enregistrés comme commandes ouvertes.`
            ),
            run: async (c) => {
              const ids = [];
              for (const [supplierId, items] of bySup) ids.push(L.createPurchaseOrder(c.store, { supplierId, items: items.map((i) => ({ productId: i.productId, qty: i.suggestedQty })) }, c.now).id);
              return { text: c.L(`Created purchase orders ${ids.map((i) => '#' + i).join(', ')}.`, `Bons de commande créés : ${ids.map((i) => '#' + i).join(', ')}.`) };
            },
          },
        };
      },
    },
    {
      id: 'ecom.forecast',
      patterns: [[/(will we sell|vont se vendre|vendrons|sell next|next (week|month|\d+ days)|prochain(e|s)? (semaine|mois|jours))/, 4], [/(forecast|prevision|prevoir|predi|projection|demande|demand|vendra|will sell|expect|attend)/, 3]],
      handler: async (ctx) => {
        const pr = needProduct(ctx);
        if (pr.reply) return pr.reply;
        const p = pr.product;
        const per = period(ctx.text, { key: '14d', days: 14 });
        const days = Math.min(90, Math.max(1, per.key === 'today' ? 1 : per.days));
        const f = L.forecast(ctx.store, p.id, days, ctx.now);
        const cover = f.perDay > 0 ? p.stock / f.perDay : null;
        const short = p.stock < f.total;
        return {
          text: ctx.L(
            `${pname(ctx, p)}: expect about ${f.total} units over the next ${days} days (~${f.perDay.toFixed(1)}/day). You have ${p.stock}${cover != null ? `, roughly ${Math.round(cover)} days of cover` : ''}.${short ? ' You will run short, consider reordering.' : ''}`,
            `${pname(ctx, p)} : environ ${f.total} unités attendues sur les ${days} prochains jours (~${f.perDay.toFixed(1)}/jour). Stock actuel ${p.stock}${cover != null ? `, soit environ ${Math.round(cover)} jours de couverture` : ''}.${short ? ' Il y aura une rupture, pensez à réapprovisionner.' : ''}`
          ),
          data: { forecast: f.points, history: f.history.slice(-28) },
          chart: { type: 'forecast', history: f.history.slice(-28), forecast: f.points.map((x) => x.qty) },
        };
      },
    },
    {
      id: 'ecom.top',
      patterns: [[/(best.?sell|\btop \d+\b|\btop (products|produits|sellers|items|ventes)|selling (best|most)|sells? (best|most)|se vendent? (le )?(mieux|plus)|meilleures? ventes|plus vendus?|plus populaires?|most (sold|popular)|bestsell)/, 4]],
      handler: async (ctx) => {
        const per = period(ctx.text);
        const lim = ctx.norm.match(/\btop (\d+)/);
        const rows = L.topSellers(ctx.store, per.days, ctx.now, lim ? Math.min(20, Number(lim[1])) : 5);
        return {
          text: ctx.L(`Top sellers over the last ${per.days} days:`, `Meilleures ventes sur les ${per.days} derniers jours :`),
          ...table([ctx.L('Product', 'Produit'), ctx.L('Units', 'Unités'), ctx.L('Revenue', 'CA')], rows.map((r) => [rname(ctx, r), r.units, money(ctx, r.revenue)])),
        };
      },
    },
    {
      id: 'ecom.revenue',
      patterns: [[/(chiffre d.?affaires|revenue|sales|ventes|\bca\b(?!\s+(?:coute|cout|fait|va|sert|veut|marche|se|depend))|turnover|combien (a.t.on|avons.nous|ai.je) (vendu|gagne)|earned|how much (did we|have we) (sell|sold|make|made))/, 3]],
      handler: async (ctx) => {
        const per = period(ctx.text, { key: 'week', days: 7 });
        const r = L.revenue(ctx.store, per.days, ctx.now, per.offset || 0);
        const label = { today: ctx.L('today', "aujourd'hui"), yesterday: ctx.L('yesterday', 'hier') }[per.key] || ctx.L(`last ${per.days} days`, `${per.days} derniers jours`);
        return {
          text: ctx.L(`Revenue ${label}: ${money(ctx, r.total)} from ${r.orders} orders and ${r.units} units (avg basket ${money(ctx, r.aov)}).`, `CA ${label} : ${money(ctx, r.total)} pour ${r.orders} commandes et ${r.units} unités (panier moyen ${money(ctx, r.aov)}).`),
          data: r,
          chart: per.days >= 7 ? { type: 'bars', values: L.revenueByDay(ctx.store, Math.min(per.days, 60), ctx.now).map((d) => d.total) } : undefined,
        };
      },
    },
    {
      id: 'ecom.dead',
      patterns: [[/((haven.?t|have not|didn.?t|not|never) (been )?(sold|selling)|pas (ete )?vendus?|n.ont pas ete vendus|dormant|dead stock|not selling|ne se vend|invendus?|slow.?mov|stock mort|aucune vente|no sales|rotation lente)/, 4]],
      handler: async (ctx) => {
        const per = period(ctx.text, { key: '30d', days: 30 });
        const rows = L.deadStock(ctx.store, per.days, ctx.now);
        if (!rows.length) return { text: ctx.L(`Everything sold at least once in the last ${per.days} days.`, `Tout s'est vendu au moins une fois sur les ${per.days} derniers jours.`) };
        return {
          text: ctx.L(`${rows.length} products had no sales in ${per.days} days. Cash tied up: ${money(ctx, rows.reduce((s, r) => s + r.tiedUp, 0))}.`, `${rows.length} produits sans vente en ${per.days} jours. Capital immobilisé : ${money(ctx, rows.reduce((s, r) => s + r.tiedUp, 0))}.`),
          ...table([ctx.L('Product', 'Produit'), 'Stock', ctx.L('Tied up', 'Immobilisé')], rows.slice(0, 10).map((r) => [rname(ctx, r), r.stock, money(ctx, r.tiedUp)])),
        };
      },
    },
    {
      id: 'ecom.abc',
      patterns: [[/\babc\b|pareto/, 4]],
      handler: async (ctx) => {
        const rows = L.abcClassification(ctx.store, 90, ctx.now);
        const cnt = { A: 0, B: 0, C: 0 };
        rows.forEach((r) => cnt[r.class]++);
        return {
          text: ctx.L(`ABC analysis (90 days): ${cnt.A} A-products make 80% of revenue, ${cnt.B} B, ${cnt.C} C.`, `Analyse ABC (90 jours) : ${cnt.A} produits A font 80% du CA, ${cnt.B} B, ${cnt.C} C.`),
          ...table([ctx.L('Product', 'Produit'), ctx.L('Class', 'Classe'), ctx.L('Share', 'Part')], rows.slice(0, 10).map((r) => [rname(ctx, r), r.class, (r.share * 100).toFixed(1) + '%'])),
        };
      },
    },
    {
      id: 'ecom.recommend',
      patterns: [[/(recommand|similar|similaire|goes with|go with|va avec|vont avec|often bought|souvent achete|bought together|ensemble|associe|cross.?sell|complete)/, 3]],
      handler: async (ctx) => {
        const pr = needProduct(ctx);
        if (pr.reply) return pr.reply;
        const rows = L.recommend(ctx.store, pr.product.id);
        if (!rows.length) return { text: ctx.L('Not enough order history for that product.', 'Pas assez d\'historique de commandes pour ce produit.') };
        return {
          text: ctx.L(`Customers who buy ${pname(ctx, pr.product)} also buy:`, `Les clients qui achètent ${pname(ctx, pr.product)} achètent aussi :`),
          ...table([ctx.L('Product', 'Produit'), ctx.L('Together', 'Ensemble'), ctx.L('Rate', 'Taux')], rows.map((r) => [rname(ctx, r), r.together, (r.rate * 100).toFixed(0) + '%'])),
        };
      },
    },
    {
      id: 'ecom.order_status',
      patterns: [[/(commande|order|cmd|colis|livraison|delivery|tracking|suivi|#)\s*(n|no|num|number|numero)?\s*[°#:]?\s*#?\d{3,}/, 5], [/(where is|ou est|status of|statut|etat de)[^.]*(order|commande|colis)/, 3]],
      handler: async (ctx) => {
        const m = ctx.norm.match(/(\d{3,})/);
        if (!m) return { text: ctx.L('What is the order number?', 'Quel est le numéro de commande ?') };
        const id = Number(m[1]);
        // status change?
        const st = statusFromText(ctx.norm);
        if (st && /(mark|marque|passe|set|change|mets|annule|cancel|update)/.test(ctx.norm)) return setStatusFlow(ctx, id, st);
        const o = ctx.store.get('orders', id);
        if (!o) return { text: ctx.L(`I cannot find order #${id}.`, `Je ne trouve pas la commande n°${id}.`) };
        ctx.session.last.orderId = id;
        const d = L.describeOrder(ctx.store, o);
        const sl = { pending: ctx.L('pending payment', 'en attente de paiement'), paid: ctx.L('paid, being prepared', 'payée, en préparation'), shipped: ctx.L('shipped', 'expédiée'), delivered: ctx.L('delivered', 'livrée'), cancelled: ctx.L('cancelled', 'annulée') }[o.status];
        return {
          text: ctx.L(`Order #${id} is ${sl}. ${d.customer ? 'Customer: ' + d.customer + '. ' : ''}Placed ${o.createdAt.slice(0, 10)}, total ${money(ctx, o.total)}.`, `La commande n°${id} est ${sl}. ${d.customer ? 'Client : ' + d.customer + '. ' : ''}Passée le ${o.createdAt.slice(0, 10)}, total ${money(ctx, o.total)}.`),
          ...table([ctx.L('Product', 'Produit'), ctx.L('Qty', 'Qté'), ctx.L('Price', 'Prix')], d.lines.map((l) => [rname(ctx, l), l.qty, money(ctx, l.price)])),
          data: d,
        };
      },
    },
    {
      id: 'ecom.set_status',
      confirm: true,
      patterns: [[/(mark|marque|passe|set|change|mets|met)[^.]*(commande|order)[^.]*(paid|payee|shipped|expediee|livree|delivered|annulee|cancel)/, 4], [/(annule|cancel)[^.]*(commande|order)/, 4]],
      handler: async (ctx) => {
        const m = ctx.norm.match(/(\d{3,})/);
        const id = m ? Number(m[1]) : ctx.session.last.orderId;
        const st = statusFromText(ctx.norm);
        if (!id || !st) return { text: ctx.L('Tell me the order number and the new status (paid, shipped, delivered, cancelled).', 'Donnez-moi le numéro de commande et le nouveau statut (payée, expédiée, livrée, annulée).') };
        return setStatusFlow(ctx, id, st);
      },
    },
    {
      id: 'ecom.list_orders',
      patterns: [[/(dernieres commandes|recent orders|latest orders|orders (today|pending|to ship)|commandes (en attente|du jour|aujourd|a expedier|recentes))/, 4]],
      handler: async (ctx) => {
        const pending = /(pending|en attente|to ship|a expedier)/.test(ctx.norm);
        let rows = ctx.store.col('orders').slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (pending) rows = rows.filter((o) => o.status === 'pending' || o.status === 'paid');
        rows = rows.slice(0, 8);
        return {
          text: pending ? ctx.L('Orders waiting to ship:', 'Commandes à expédier :') : ctx.L('Latest orders:', 'Dernières commandes :'),
          ...table(['#', ctx.L('Date', 'Date'), ctx.L('Status', 'Statut'), 'Total'], rows.map((o) => [o.id, o.createdAt.slice(0, 10), lab(ctx.lang, o.status), money(ctx, o.total)])),
        };
      },
    },
    {
      id: 'ecom.adjust',
      confirm: true,
      patterns: [[/\b(ajoute|ajouter|add|retire|retirer|remove|enleve|recu|recois|received|receive|reception|restock)\b[^.]*\d+/, 4], [/\b\d+\s*(unites?|units?|pcs|pieces?)\b/, 1]],
      handler: async (ctx) => {
        const nums = numbers(ctx.text);
        if (!nums.length) return null;
        const qty = Math.round(nums[0]);
        const neg = /\b(retire|retirer|remove|enleve|sortie|deduct)\b/.test(ctx.norm);
        const pr = needProduct(ctx, { allowLast: false });
        if (pr.reply) return pr.reply;
        const p = pr.product;
        const delta = neg ? -qty : qty;
        if (p.stock + delta < 0) return { text: ctx.L(`Cannot remove ${qty}: only ${p.stock} in stock.`, `Impossible de retirer ${qty} : seulement ${p.stock} en stock.`) };
        return {
          confirm: {
            summary: ctx.L(`${delta > 0 ? 'Add' : 'Remove'} ${Math.abs(delta)} units ${delta > 0 ? 'to' : 'from'} ${pname(ctx, p)}: stock goes from ${p.stock} to ${p.stock + delta}.`, `${delta > 0 ? 'Ajouter' : 'Retirer'} ${Math.abs(delta)} unités ${delta > 0 ? 'à' : 'de'} ${pname(ctx, p)} : le stock passe de ${p.stock} à ${p.stock + delta}.`),
            run: async (c) => {
              const u = L.adjustStock(c.store, p.id, delta, 'chat adjustment', c.now);
              return { text: c.L(`Done. ${pname(c, u)} now has ${u.stock} in stock.`, `C'est fait. ${pname(c, u)} : ${u.stock} en stock.`) };
            },
          },
        };
      },
    },
    {
      id: 'ecom.price',
      patterns: [[/(prix|price|combien (coute|cout)|how much (is|are|does|do)|coute|tarif|margin|marge)/, 3]],
      handler: async (ctx) => {
        const pr = needProduct(ctx);
        if (pr.reply) return pr.reply;
        const p = pr.product;
        const margin = ((p.price - p.cost) / p.price) * 100;
        return { text: ctx.L(`${pname(ctx, p)}: ${money(ctx, p.price)} (cost ${money(ctx, p.cost)}, margin ${margin.toFixed(0)}%).`, `${pname(ctx, p)} : ${money(ctx, p.price)} (coût ${money(ctx, p.cost)}, marge ${margin.toFixed(0)}%).`) };
      },
    },
    {
      id: 'ecom.stock',
      patterns: [[/(stock|combien|how many|do we have|avons.nous|disponible|available|il reste|reste.t.il|quantite|en stock|in stock|have in|inventory|inventaire)/, 2.5]],
      handler: (ctx) => stockHandler(ctx),
    },
    {
      id: 'ecom.search',
      patterns: [[/(cherche|search|find|trouve|montre|show|liste|list|affiche|produits?|products?|catalog|catalogue|moins de|under|below|less than|plus de|above|more than|cheap|pas cher|budget)/, 2]],
      handler: async (ctx) => {
        const n = ctx.norm;
        const nums = numbers(ctx.text);
        let maxPrice, minPrice, category;
        if (nums.length && /(moins de|under|below|less than|max|budget|jusqu)/.test(n)) maxPrice = nums[0];
        else if (nums.length && /(plus de|above|more than|over|min|au moins)/.test(n)) minPrice = nums[0];
        for (const [k, v] of Object.entries(CAT_ALIASES)) if (new RegExp(`\\b${k}\\b`).test(n)) category = v;
        const r = resolveProduct(ctx);
        let rows;
        if (r.product && !category) rows = [r.product];
        else if (r.ambiguous) rows = r.ambiguous;
        else rows = L.listProducts(ctx.store, { category, maxPrice, minPrice, limit: 12 });
        if (!rows.length) return { text: ctx.L('No product matches.', 'Aucun produit ne correspond.') };
        if (rows.length === 1) ctx.session.last.productId = rows[0].id;
        return {
          text: ctx.L(`${rows.length} product(s):`, `${rows.length} produit(s) :`),
          ...table([ctx.L('Product', 'Produit'), 'SKU', ctx.L('Price', 'Prix'), 'Stock'], rows.map((p) => [pname(ctx, p), p.sku, money(ctx, p.price), p.stock])),
        };
      },
    },
  ],
};

async function stockHandler(ctx) {
  const pr = needProduct(ctx);
  if (pr.reply) return pr.reply;
  const p = pr.product;
  const f = L.forecast(ctx.store, p.id, 14, ctx.now);
  const onOrder = L.openPurchaseQty(ctx.store, p.id);
  const cover = f.perDay > 0 ? Math.round(p.stock / f.perDay) : null;
  return {
    text: ctx.L(
      `${pname(ctx, p)} (${p.sku}): ${p.stock} in stock [${stockFlag(ctx, p)}], reorder point ${p.reorderPoint}. Selling ~${f.perDay.toFixed(1)}/day${cover != null ? `, about ${cover} days of cover` : ''}.${onOrder ? ` ${onOrder} on order.` : ''} Price ${money(ctx, p.price)}.`,
      `${pname(ctx, p)} (${p.sku}) : ${p.stock} en stock [${stockFlag(ctx, p)}], seuil ${p.reorderPoint}. Ventes ~${f.perDay.toFixed(1)}/jour${cover != null ? `, environ ${cover} jours de couverture` : ''}.${onOrder ? ` ${onOrder} en commande.` : ''} Prix ${money(ctx, p.price)}.`
    ),
    data: { product: p },
  };
}

function statusFromText(n) {
  if (/(annule|cancel)/.test(n)) return 'cancelled';
  if (/(expedi|ship)/.test(n)) return 'shipped';
  if (/(livre|deliver)/.test(n)) return 'delivered';
  if (/(paid|payee|paye|pay[eé])/.test(n)) return 'paid';
  return null;
}

function setStatusFlow(ctx, id, st) {
  const o = ctx.store.get('orders', id);
  if (!o) return { text: ctx.L(`I cannot find order #${id}.`, `Je ne trouve pas la commande n°${id}.`) };
  const sfr = { pending: 'en attente', paid: 'payée', shipped: 'expédiée', delivered: 'livrée', cancelled: 'annulée' };
  if (o.status === st) return { text: ctx.L(`Order #${id} is already ${st}.`, `La commande n°${id} est déjà ${sfr[st]}.`) };
  try {
    // dry-run validation using the same rules
    const allowed = { pending: ['paid', 'cancelled'], paid: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] }[o.status];
    if (!allowed.includes(st)) throw new Error(ctx.L(`Cannot go from ${o.status} to ${st}.`, `Impossible de passer de ${o.status} à ${st}.`));
  } catch (e) {
    return { text: e.message };
  }
  return {
    confirm: {
      summary: ctx.L(`Change order #${id} from ${o.status} to ${st}${st === 'cancelled' ? ' (items go back to stock)' : ''}.`, `Passer la commande n°${id} de ${o.status} à ${st}${st === 'cancelled' ? ' (les articles retournent en stock)' : ''}.`),
      run: async (c) => {
        L.setOrderStatus(c.store, id, st, c.now);
        return { text: c.L(`Order #${id} is now ${st}.`, `La commande n°${id} est maintenant ${st}.`) };
      },
    },
  };
}
