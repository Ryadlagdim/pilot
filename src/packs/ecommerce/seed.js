// Deterministic demo data: 36 products, 5 suppliers, 60 customers, ~90 days of orders.
import { rng, addDays } from '../../core/text.js';

// [sku, name, nameFr, category, price, cost, popularity, supplier(0-4), startStockFactor]
const CATALOG = [
  ['EL-001', 'Wireless Mouse', 'Souris sans fil', 'Electronics', 149, 70, 9, 0, 1.2],
  ['EL-002', 'Mechanical Keyboard', 'Clavier mécanique', 'Electronics', 549, 300, 5, 0, 0.9],
  ['EL-003', 'USB-C Cable 1m', 'Câble USB-C 1m', 'Electronics', 59, 18, 14, 0, 1.5],
  ['EL-004', 'Bluetooth Headphones', 'Casque Bluetooth', 'Electronics', 399, 210, 6, 0, 0.35],
  ['EL-005', 'Phone Charger 20W', 'Chargeur téléphone 20W', 'Electronics', 129, 55, 11, 0, 0.25],
  ['EL-006', 'Laptop Stand', 'Support ordinateur portable', 'Electronics', 199, 95, 4, 0, 1.4],
  ['EL-007', 'Webcam HD', 'Webcam HD', 'Electronics', 289, 150, 3, 0, 1.0],
  ['EL-008', 'Power Bank 10000mAh', 'Batterie externe 10000mAh', 'Electronics', 219, 110, 7, 0, 0.8],
  ['HM-001', 'Ceramic Mug', 'Tasse en céramique', 'Home', 45, 14, 10, 1, 1.6],
  ['HM-002', 'Scented Candle', 'Bougie parfumée', 'Home', 89, 30, 8, 1, 1.1],
  ['HM-003', 'Cotton Bed Sheets', 'Draps en coton', 'Home', 349, 170, 3, 1, 1.0],
  ['HM-004', 'Desk Lamp LED', 'Lampe de bureau LED', 'Home', 179, 80, 5, 1, 0.6],
  ['HM-005', 'Storage Basket', 'Panier de rangement', 'Home', 99, 38, 4, 1, 1.3],
  ['HM-006', 'Wall Clock', 'Horloge murale', 'Home', 129, 52, 2, 1, 2.2],
  ['HM-007', 'Kitchen Knife Set', 'Set de couteaux de cuisine', 'Home', 259, 120, 3, 1, 0.9],
  ['FS-001', 'Cotton T-Shirt', 'T-shirt en coton', 'Fashion', 99, 32, 13, 2, 1.4],
  ['FS-002', 'Denim Jeans', 'Jean en denim', 'Fashion', 349, 160, 6, 2, 1.0],
  ['FS-003', 'Running Shoes', 'Chaussures de course', 'Fashion', 599, 290, 5, 2, 0.5],
  ['FS-004', 'Wool Scarf', 'Écharpe en laine', 'Fashion', 149, 55, 4, 2, 1.2],
  ['FS-005', 'Leather Belt', 'Ceinture en cuir', 'Fashion', 189, 70, 3, 2, 1.0],
  ['FS-006', 'Sports Socks 3-pack', 'Chaussettes de sport x3', 'Fashion', 69, 22, 9, 2, 1.7],
  ['FS-007', 'Winter Jacket', 'Veste d\'hiver', 'Fashion', 799, 380, 2, 2, 1.8],
  ['BT-001', 'Argan Oil 100ml', 'Huile d\'argan 100ml', 'Beauty', 119, 40, 10, 3, 1.1],
  ['BT-002', 'Face Cream', 'Crème visage', 'Beauty', 159, 55, 6, 3, 0.7],
  ['BT-003', 'Shampoo 400ml', 'Shampooing 400ml', 'Beauty', 59, 20, 9, 3, 1.3],
  ['BT-004', 'Perfume 50ml', 'Parfum 50ml', 'Beauty', 449, 200, 3, 3, 1.0],
  ['BT-005', 'Hand Soap', 'Savon pour les mains', 'Beauty', 29, 8, 12, 3, 0.2],
  ['SP-001', 'Yoga Mat', 'Tapis de yoga', 'Sports', 179, 70, 5, 4, 1.0],
  ['SP-002', 'Dumbbell Set 10kg', 'Set d\'haltères 10kg', 'Sports', 349, 160, 3, 4, 1.1],
  ['SP-003', 'Water Bottle 1L', 'Gourde 1L', 'Sports', 79, 25, 11, 4, 1.2],
  ['SP-004', 'Resistance Bands', 'Bandes de résistance', 'Sports', 99, 30, 6, 4, 1.0],
  ['SP-005', 'Football Size 5', 'Ballon de football taille 5', 'Sports', 139, 55, 4, 4, 1.5],
  ['ST-001', 'Notebook A5', 'Cahier A5', 'Stationery', 25, 7, 12, 4, 1.8],
  ['ST-002', 'Gel Pens 10-pack', 'Stylos gel x10', 'Stationery', 39, 12, 10, 4, 1.4],
  ['ST-003', 'Desk Organizer', 'Organiseur de bureau', 'Stationery', 89, 33, 3, 4, 2.4],
  ['ST-004', 'Sticky Notes', 'Notes adhésives', 'Stationery', 19, 5, 9, 4, 0.15],
  ['ST-005', 'Backpack 25L', 'Sac à dos 25L', 'Stationery', 249, 110, 4, 4, 0.9],
];

const BUNDLES = { 'EL-001': 'EL-002', 'EL-002': 'EL-001', 'EL-005': 'EL-003', 'EL-003': 'EL-005', 'FS-001': 'FS-002', 'FS-003': 'FS-006', 'SP-001': 'SP-004', 'ST-001': 'ST-002', 'BT-001': 'BT-002', 'HM-004': 'HM-006' };

const SUPPLIERS = [
  ['TechSource Casablanca', 'orders@techsource.example', 10],
  ['Maison & Déco SARL', 'achats@maisondeco.example', 7],
  ['Atlas Textile', 'contact@atlastextile.example', 14],
  ['Argana Cosmetics', 'sales@argana.example', 5],
  ['Sport & Papier Distribution', 'b2b@sportpapier.example', 6],
];

const FIRST = ['Youssef', 'Fatima', 'Mehdi', 'Salma', 'Omar', 'Khadija', 'Anas', 'Imane', 'Hamza', 'Sara', 'Reda', 'Nadia', 'Ayoub', 'Hajar', 'Karim', 'Zineb', 'Amine', 'Meryem', 'Walid', 'Loubna'];
const LAST = ['Benali', 'El Idrissi', 'Alaoui', 'Tazi', 'Berrada', 'Fassi', 'Lahlou', 'Chraibi', 'Bennani', 'Amrani', 'Saidi', 'Ouazzani'];
const CITIES = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Fès', 'Agadir', 'Témara', 'Meknès', 'Oujda', 'Kénitra'];

export function seedEcommerce(store, now = new Date(), seed = 42) {
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  store.data.suppliers = SUPPLIERS.map(([name, email, leadTimeDays], i) => ({ id: i + 1, name, email, leadTimeDays }));
  store.data.customers = Array.from({ length: 60 }, (_, i) => {
    const f = pick(FIRST), l = pick(LAST);
    return { id: i + 1, name: `${f} ${l}`, email: `${f}.${l}`.toLowerCase().replace(/\s/g, '') + '@example.com', city: pick(CITIES) };
  });
  const products = CATALOG.map(([sku, name, nameFr, category, price, cost, pop, sup, sf], i) => ({
    id: i + 1, sku, name, nameFr, category, price, cost, popularity: pop, supplierId: sup + 1, active: true,
    minOrderQty: pop > 8 ? 20 : 5, reorderPoint: Math.max(4, Math.round(pop * 1.5)),
    stock: Math.round(pop * 12 * sf),
  }));
  store.data.products = products;
  store.data.orders = [];
  store.data.movements = [];
  store.data.purchaseOrders = [];
  const bySku = new Map(products.map((p) => [p.sku, p]));
  const weights = products.map((p) => p.popularity);
  const totalW = weights.reduce((a, b) => a + b, 0);
  const DORMANT = new Set(['ST-003', 'HM-006', 'FS-007']); // demo "dead stock"
  let curDay = 89;
  const choose = () => {
    for (;;) {
      let x = r() * totalW;
      let pick_ = products[0];
      for (let i = 0; i < products.length; i++) if ((x -= weights[i]) <= 0) { pick_ = products[i]; break; }
      if (curDay < 45 && DORMANT.has(pick_.sku)) continue;
      return pick_;
    }
  };
  let id = 1;
  for (let d = 89; d >= 0; d--) {
    curDay = d;
    const date = addDays(now, -d);
    const dow = date.getUTCDay();
    const growth = 1 + (90 - d) / 90 * 0.25; // shop is growing
    const n = Math.round((7 + (dow === 5 || dow === 6 ? 4 : 0) + r() * 4) * growth);
    for (let k = 0; k < n; k++) {
      const first = choose();
      const items = new Map([[first.id, 1 + Math.floor(r() * 2)]]);
      if (BUNDLES[first.sku] && r() < 0.4) items.set(bySku.get(BUNDLES[first.sku]).id, 1);
      if (r() < 0.3) { const x = choose(); if (!items.has(x.id)) items.set(x.id, 1 + Math.floor(r() * 2)); }
      const lines = [...items].map(([pid, qty]) => ({ productId: pid, qty, price: products[pid - 1].price }));
      const ts = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 8 + Math.floor(r() * 13), Math.floor(r() * 60)));
      let status = 'delivered';
      if (d < 1) status = pick(['pending', 'paid', 'paid']);
      else if (d < 3) status = pick(['paid', 'shipped', 'shipped']);
      else if (d < 7 && r() < 0.3) status = 'shipped';
      if (r() < 0.04 && d > 0) status = 'cancelled';
      store.data.orders.push({
        id: 1000 + id++, customerId: 1 + Math.floor(r() * 60), status, createdAt: ts.toISOString(), updatedAt: ts.toISOString(),
        total: lines.reduce((s, l) => s + l.qty * l.price, 0), items: lines,
      });
    }
  }
  // stock levels from real sales rates: sf < 0.7 means the product is running low
  const since = addDays(now, -28).toISOString();
  const units = new Map();
  for (const o of store.data.orders) if (o.status !== 'cancelled' && o.createdAt >= since) for (const l of o.items) units.set(l.productId, (units.get(l.productId) || 0) + l.qty);
  const sfOf = new Map(CATALOG.map((c, i) => [i + 1, c[8]]));
  for (const p of products) {
    const rate = (units.get(p.id) || 0) / 28;
    const lead = SUPPLIERS[p.supplierId - 1][2];
    p.reorderPoint = Math.max(3, Math.ceil(rate * (lead + 2)));
    p.stock = DORMANT.has(p.sku) ? 25 : Math.max(0, Math.round(rate * 28 * sfOf.get(p.id)));
    p.minOrderQty = rate > 1 ? 20 : 5;
    delete p.popularity;
  }
  // two open purchase orders so reorder suggestions account for stock on the way
  const low = products.filter((p) => p.stock <= p.reorderPoint).slice(0, 2);
  low.forEach((p, i) => {
    store.data.purchaseOrders.push({
      id: i + 1, supplierId: p.supplierId, status: 'open', createdAt: addDays(now, -3).toISOString(),
      expectedAt: addDays(now, 4).toISOString(), receivedAt: null, items: [{ productId: p.id, qty: p.minOrderQty * 3, unitCost: p.cost }],
    });
  });
  return store;
}
