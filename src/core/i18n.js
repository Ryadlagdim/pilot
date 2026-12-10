// Every user-visible word of Pilot, in English and French: the web UI, the API errors and
// the labels for data values (order status, urgency, ticket status).
// One catalog, so the FR/EN switch cannot miss a screen.

export const SUPPORTED = ['en', 'fr'];

/** Fallback language when nothing tells us what the visitor reads. */
export const FALLBACK = 'fr';

const DICT = {
  en: {
    'app.title': 'Pilot - bilingual business assistant',
    'app.business': 'Business',
    'app.reset': 'Reset',
    'app.resetTitle': 'Reset demo data',
    'app.modeLocal': 'Live demo: runs entirely in your browser, no server',
    'app.modeRemote': 'Connected to Pilot server',
    'app.mic': 'Voice input',
    'app.placeholder': 'Ask in English or French...',
    'app.send': 'Send',
    'app.language': 'Language',

    'tab.dashboard': 'Dashboard',
    'tab.inventory': 'Inventory',
    'tab.orders': 'Orders',
    'tab.reorder': 'Reorder',
    'tab.faq': 'Knowledge',
    'tab.brain': 'Brain',
    'tab.ai': 'Local AI',
    'tab.data': 'Data',

    'chat.greeting': 'Hello! I am the assistant of {name}. Ask me anything, or type "help".',
    'chat.error': 'Error: ',
    'chat.good': 'Good answer',
    'chat.wrong': 'Wrong answer',
    'chat.thanksWrong': 'Thanks, noted that was wrong. Tell me what you meant: "no, I meant ..."',
    'chat.fixed': 'fixed: ',
    'chat.learned': 'Learned. Try asking: "{q}"',
    'chat.importError': 'Import error: ',
    'chat.localModel': 'local model',

    'dash.revenue30': 'Revenue 30d',
    'dash.orders': 'Orders',
    'dash.avgBasket': 'Avg basket',
    'dash.stockValue': 'Stock value',
    'dash.lowStock': 'Low stock',
    'dash.outOfStock': 'Out of stock',
    'dash.revenuePerDay': 'Revenue per day',
    'dash.topSellers': 'Top sellers',
    'col.product': 'Product',
    'col.units': 'Units',
    'col.revenue': 'Revenue',
    'col.price': 'Price',
    'col.stock': 'Stock',
    'col.sku': 'SKU',
    'col.date': 'Date',
    'col.total': 'Total',
    'col.customer': 'Customer',
    'col.status': 'Status',
    'col.cover': 'Cover (d)',
    'col.qty': 'Qty',
    'col.cost': 'Cost',
    'col.supplier': 'Supplier',
    'col.urgency': 'Urgency',
    'col.reorder': 'Reorder at',

    'inv.search': 'Search...',
    'inv.clickRow': 'Click a row to ask the assistant about it.',
    'reo.note': 'Demand forecast + safety stock, minus open purchase orders. Say "create purchase orders" in the chat.',

    'kb.teachTitle': 'Teach a new answer',
    'kb.teachNote': 'Add a question/answer pair. The assistant uses it immediately, in the language of your text.',
    'kb.question': 'Question',
    'kb.answer': 'Answer',
    'kb.add': 'Add',
    'kb.capabilities': 'Capabilities',

    'brain.note': 'What Pilot has learned from you. Stored in this browser (or as JSON on the server). Business data is not included.',
    'brain.taughtAnswers': 'Taught answers',
    'brain.phrasings': 'Learned phrasings',
    'brain.corrections': 'Corrections',
    'brain.aliases': 'Aliases',
    'brain.facts': 'Remembered facts',
    'brain.teach': 'Teach',
    'brain.teachButton': 'Teach',
    'brain.hint': 'In chat: "when I say X answer Y", "no, I meant ...", "remember that my supplier is ...", "forget ...".',
    'brain.whenISay': 'When I say...',
    'brain.answerHere': 'Answer...',
    'brain.taught': 'Taught',
    'brain.factsTitle': 'Facts',
    'brain.export': 'Export',
    'brain.import': 'Import',
    'brain.clear': 'Clear',
    'brain.confirmErase': 'Erase everything Pilot learned?',
    'brain.imported': 'Memory imported.',

    'ai.warn': '⚠ Optional: downloads a small model (about 0.3 to 0.5 GB) once, then caches it. It runs in your browser (WebGPU, else slower WASM). On a modest device expect several seconds per answer.',
    'ai.note': 'The rule engine stays the fast path. The model only handles unknown questions: it picks a known action or rephrases the FAQ. Numbers (stock, orders) always come from the tools, never from the model. Apache-2.0 licensed.',
    'ai.enable': 'Download & enable',
    'ai.reenable': 'Re-enable',
    'ai.turnOff': 'Turn off',
    'ai.on': 'ON',
    'ai.off': 'OFF',
    'ai.loading': 'Loading model...',
    'ai.downloading': 'Downloading {file} {done}/{total} MB',
    'ai.readyOn': 'Ready on {device} ({dtype}).',
    'ai.failed': 'Failed: ',
    'ai.serverTitle': 'Local AI (server)',
    'ai.serverEnabled': 'Enabled: {name}. Stats: {stats}',
    'ai.serverDisabled': 'Not enabled. Start the server with LOCAL_MODEL=ollama:qwen2.5:0.5b (or llamacpp, plus LOCAL_MODEL_URL).',

    'data.note': 'Use the REST API: GET /api/products, /api/orders, /api/kpis ...',

    'status.pending': 'pending',
    'status.paid': 'paid',
    'status.shipped': 'shipped',
    'status.delivered': 'delivered',
    'status.cancelled': 'cancelled',
    'status.ok': 'ok',
    'status.open': 'open',
    'status.closed': 'closed',
    'status.booked': 'booked',
    'status.low': 'low',
    'status.critical': 'critical',
    'status.high': 'high',
    'status.normal': 'normal',
    'status.urgent': 'urgent',

    'api.messageRequired': 'message is required',
    'api.unknownSession': 'unknown session',
    'api.badRating': 'rating must be 1 or -1',
    'api.qaRequired': 'q and a are required',
    'api.notFound': 'Not found',
    'api.productNotFound': 'Product not found',
    'api.orderNotFound': 'Order not found',
    'api.skuExists': 'SKU already exists',
    'api.productFields': 'sku, name and price are required',
    'api.deltaRequired': 'delta (integer) is required',
    'api.badRequest': 'Bad request',
    'api.unauthorized': 'invalid or missing X-API-Key',
    'api.bodyTooLarge': 'body too large',
    'api.badJson': 'invalid JSON',
  },

  fr: {
    'app.title': 'Pilot - assistant d\'entreprise bilingue',
    'app.business': 'Activité',
    'app.reset': 'Réinitialiser',
    'app.resetTitle': 'Réinitialiser les données de démo',
    'app.modeLocal': 'Démo : tout tourne dans votre navigateur, sans serveur',
    'app.modeRemote': 'Connecté au serveur Pilot',
    'app.mic': 'Saisie vocale',
    'app.placeholder': 'Posez votre question en français ou en anglais...',
    'app.send': 'Envoyer',
    'app.language': 'Langue',

    'tab.dashboard': 'Synthèse',
    'tab.inventory': 'Inventaire',
    'tab.orders': 'Commandes',
    'tab.reorder': 'Réappro',
    'tab.faq': 'Connaissances',
    'tab.brain': 'Cerveau',
    'tab.ai': 'IA locale',
    'tab.data': 'Données',

    'chat.greeting': 'Bonjour ! Je suis l\'assistant de {name}. Posez-moi une question, ou tapez « aide ».',
    'chat.error': 'Erreur : ',
    'chat.good': 'Bonne réponse',
    'chat.wrong': 'Mauvaise réponse',
    'chat.thanksWrong': 'Merci, je note que ce n\'était pas la bonne réponse. Dites-moi ce que vous vouliez : « non, je voulais ... »',
    'chat.fixed': 'corrigé : ',
    'chat.learned': 'Appris. Essayez : « {q} »',
    'chat.importError': 'Erreur d\'import : ',
    'chat.localModel': 'modèle local',

    'dash.revenue30': 'CA 30 j',
    'dash.orders': 'Commandes',
    'dash.avgBasket': 'Panier moyen',
    'dash.stockValue': 'Valeur du stock',
    'dash.lowStock': 'Stock bas',
    'dash.outOfStock': 'En rupture',
    'dash.revenuePerDay': 'Chiffre d\'affaires par jour',
    'dash.topSellers': 'Meilleures ventes',
    'col.product': 'Produit',
    'col.units': 'Unités',
    'col.revenue': 'CA',
    'col.price': 'Prix',
    'col.stock': 'Stock',
    'col.sku': 'Réf.',
    'col.date': 'Date',
    'col.total': 'Total',
    'col.customer': 'Client',
    'col.status': 'Statut',
    'col.cover': 'Couv. (j)',
    'col.qty': 'Qté',
    'col.cost': 'Coût',
    'col.supplier': 'Fournisseur',
    'col.urgency': 'Urgence',
    'col.reorder': 'Seuil',

    'inv.search': 'Rechercher...',
    'inv.clickRow': 'Cliquez sur une ligne pour interroger l\'assistant.',
    'reo.note': 'Prévision de demande + stock de sécurité, moins les commandes fournisseurs en cours. Dites « créer les bons de commande » dans le chat.',

    'kb.teachTitle': 'Apprendre une nouvelle réponse',
    'kb.teachNote': 'Ajoutez une paire question/réponse. L\'assistant l\'utilise immédiatement, dans la langue de votre texte.',
    'kb.question': 'Question',
    'kb.answer': 'Réponse',
    'kb.add': 'Ajouter',
    'kb.capabilities': 'Capacités',

    'brain.note': 'Ce que Pilot a appris de vous. Stocké dans ce navigateur (ou en JSON sur le serveur). Les données métier ne sont pas incluses.',
    'brain.taughtAnswers': 'Réponses apprises',
    'brain.phrasings': 'Exemples appris',
    'brain.corrections': 'Corrections',
    'brain.aliases': 'Alias',
    'brain.facts': 'Faits retenus',
    'brain.teach': 'Enseigner',
    'brain.teachButton': 'Apprendre',
    'brain.hint': 'Dans le chat : « quand je dis X réponds Y », « non, je voulais ... », « retiens que mon fournisseur est ... », « oublie ... ».',
    'brain.whenISay': 'Quand je dis...',
    'brain.answerHere': 'Répondre...',
    'brain.taught': 'Appris',
    'brain.factsTitle': 'Faits',
    'brain.export': 'Exporter',
    'brain.import': 'Importer',
    'brain.clear': 'Tout effacer',
    'brain.confirmErase': 'Tout effacer ce que Pilot a appris ?',
    'brain.imported': 'Mémoire importée.',

    'ai.warn': '⚠ Optionnel : télécharge un petit modèle (environ 0,3 à 0,5 Go) une seule fois, puis le garde en cache. Il tourne dans votre navigateur (WebGPU sinon WASM, plus lent). Sur un appareil modeste, comptez plusieurs secondes par réponse.',
    'ai.note': 'Le moteur de règles reste le chemin rapide. Le modèle ne s\'occupe que des questions inconnues : il choisit une action connue ou reformule la FAQ. Les chiffres (stock, commandes) viennent toujours des outils, jamais du modèle. Licence Apache-2.0.',
    'ai.enable': 'Télécharger et activer',
    'ai.reenable': 'Réactiver',
    'ai.turnOff': 'Désactiver',
    'ai.on': 'ACTIF',
    'ai.off': 'INACTIF',
    'ai.loading': 'Chargement du modèle...',
    'ai.downloading': 'Téléchargement de {file} {done}/{total} Mo',
    'ai.readyOn': 'Prêt sur {device} ({dtype}).',
    'ai.failed': 'Échec : ',
    'ai.serverTitle': 'IA locale (serveur)',
    'ai.serverEnabled': 'Activée : {name}. Statistiques : {stats}',
    'ai.serverDisabled': 'Non activée. Lancez le serveur avec LOCAL_MODEL=ollama:qwen2.5:0.5b (ou llamacpp, plus LOCAL_MODEL_URL).',

    'data.note': 'Utilisez l\'API REST : GET /api/products, /api/orders, /api/kpis ...',

    'status.pending': 'en attente',
    'status.paid': 'payée',
    'status.shipped': 'expédiée',
    'status.delivered': 'livrée',
    'status.cancelled': 'annulée',
    'status.ok': 'ok',
    'status.open': 'ouvert',
    'status.closed': 'fermé',
    'status.booked': 'réservé',
    'status.low': 'bas',
    'status.critical': 'critique',
    'status.high': 'élevée',
    'status.normal': 'normale',
    'status.urgent': 'urgent',

    'api.messageRequired': 'le message est obligatoire',
    'api.unknownSession': 'session inconnue',
    'api.badRating': 'la note doit être 1 ou -1',
    'api.qaRequired': 'q et a sont obligatoires',
    'api.notFound': 'Introuvable',
    'api.productNotFound': 'Produit introuvable',
    'api.orderNotFound': 'Commande introuvable',
    'api.skuExists': 'Cette référence existe déjà',
    'api.productFields': 'sku, nom et prix sont obligatoires',
    'api.deltaRequired': 'delta (entier) est obligatoire',
    'api.badRequest': 'Requête invalide',
    'api.unauthorized': 'X-API-Key manquante ou invalide',
    'api.bodyTooLarge': 'corps de requête trop volumineux',
    'api.badJson': 'JSON invalide',
  },
};

/** Translate a key. Missing keys fall back to English, then to the key itself. */
export function tr(lang, key, vars = {}) {
  const l = SUPPORTED.includes(lang) ? lang : FALLBACK;
  const s = DICT[l][key] ?? DICT.en[key] ?? key;
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
}

/** Localized label for a data value (order status, urgency, ticket status). Unknown values pass through. */
export function label(lang, value) {
  const key = `status.${String(value)}`;
  const l = SUPPORTED.includes(lang) ? lang : FALLBACK;
  return DICT[l][key] ?? DICT.en[key] ?? String(value);
}

/** Money in the reader's number format: "1,234 MAD" in English, "1 234 MAD" in French. */
export function money(n, currency = 'MAD', lang = 'en') {
  const num = Math.round(Number(n) * 100) / 100;
  const s = num.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${s} ${currency}`;
}

/**
 * Errors raised by the business logic are written in English. Translate the known ones
 * so a French screen never shows an English sentence; anything unknown passes through.
 */
const ERRORS = [
  [/^Product (\d+) not found$/, 'Produit {0} introuvable'],
  [/^Product not found$/, 'Produit introuvable'],
  [/^Order not found$/, 'Commande introuvable'],
  [/^Supplier not found$/, 'Fournisseur introuvable'],
  [/^Purchase order not found$/, 'Bon de commande introuvable'],
  [/^Purchase order is (.+)$/, 'Le bon de commande est {0}'],
  [/^delta must be a non-zero integer$/, 'delta doit être un entier non nul'],
  [/^qty must be a positive integer$/, 'la quantité doit être un entier positif'],
  [/^Order needs at least one item$/, 'Une commande doit contenir au moins un article'],
  [/^Insufficient stock for (.+?) \(have (\d+)\)$/, 'Stock insuffisant pour {0} (il reste {1})'],
  [/^Insufficient stock for (.+?) \(have (\d+), need (\d+)\)$/, 'Stock insuffisant pour {0} (il reste {1}, il en faut {2})'],
  [/^Unknown status (.+)$/, 'Statut inconnu : {0}'],
  [/^Cannot go from (\w+) to (\w+)$/, 'Impossible de passer de {0} à {1}'],
];

export function translateError(lang, message) {
  const s = String(message ?? '');
  if (lang !== 'fr') return s;
  for (const [re, out] of ERRORS) {
    const m = s.match(re);
    if (m) return out.replace(/\{(\d+)\}/g, (x, i) => m[Number(i) + 1] ?? x);
  }
  return s;
}

/** Keys of one language, for tests and tooling. */
export const keys = (lang) => Object.keys(DICT[lang] || {});

/**
 * Starting language from browser tags (navigator.languages). Follows the visitor's
 * language; French when the tags say nothing useful, as the demo shop is Moroccan.
 */
export function detectDefaultLang(tags = []) {
  const list = (Array.isArray(tags) ? tags : [tags]).filter(Boolean).map((t) => String(t).toLowerCase());
  for (const tag of list) {
    if (tag.startsWith('fr')) return 'fr';
    if (tag.startsWith('en')) return 'en';
  }
  return FALLBACK;
}
