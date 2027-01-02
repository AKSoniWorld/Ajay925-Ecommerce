// The shop's rules: stock, orders, payments, returns, manager actions.
// Runs on the server (over SQLite) and in the preview (in memory), so both behave the same.
import { cats, catOf, THEMES, quote, checkAddress, phone10, canReport, inr, indian } from './core.js';
import { tally } from './qr.js';
// pieces saved by the first versions had a making charge; turn that into the price customers were seeing
export const upgrade = (p, s) => { p.price ??= p.fixed > 0 ? Math.round(p.fixed) : Math.max(1, Math.round((p.weight * (s.rate || 0) + (p.making || 0)) * (1 + (s.gst ?? 3) / 100))); delete p.making; delete p.fixed; if (/\bUS \d/.test(p.size)) p.size = indian(p.size); return p; };
export class Bad extends Error { constructor(msg, code = 400, extra = {}) { super(msg); this.code = code; this.extra = extra; } }
const PUBLIC = ['theme', 'gst', 'codLimit', 'holdMin', 'shipFee', 'freeAbove', 'seasonTitle', 'seasonTag', 'legalName', 'address', 'phone', 'whatsapp', 'email', 'gstin', 'officer', 'origin'];

export function makeShop(db, now = () => Date.now()) {
  const iso = (t = now()) => new Date(t).toISOString();
  const need = no => db.order(String(no || '')) || (() => { throw new Bad('We could not find that order.', 404); })();
  const step = (o, status, note) => { o.status = status; o.log.push({ at: iso(), status, ...(note ? { note } : {}) }); };
  const move = (lines, sign) => { for (const l of lines) { const p = db.product(l.slug); if (p) { p.stock += sign * l.qty; db.saveProduct(p); } } };
  const enough = lines => { const n = {}; for (const l of lines) n[l.slug] = (n[l.slug] || 0) + l.qty; return Object.entries(n).every(([k, q]) => (db.product(k)?.stock ?? 0) >= q); };
  const drop = (o, why) => { move(o.lines, 1); o.why = why; step(o, 'cancelled', why); db.saveOrder(o); };
  const customer = o => { const { address, key, log, rzId, paidId, extraPay, shipmentId, srId, why, checked, ...rest } = o; return rest; };

  // a hidden category takes its pieces off the website with it
  const shelf = s => db.products().map(p => p.live && !catOf(s, p.cat)?.live ? { ...p, live: false } : p);

  const shop = {
    // What any visitor may see
    view(online = true, texts = true) {
      const s = db.settings();
      return {
        settings: { ...Object.fromEntries(PUBLIC.map(k => [k, s[k]])), cats: cats(s).filter(x => x.live), online, texts },
        products: shelf(s).filter(p => p.live),
      };
    },
    // Unpaid online orders give their stock back when the hold ends.
    expire() { return db.tx(() => { let n = 0; for (const o of db.ordersBy({ status: 'pending' })) if (Date.parse(o.holdTill) <= now()) { drop(o, 'expired'); n++; } return n; }); },
    place(phone, b, online = true) {
      shop.expire();
      return db.tx(() => {
        const key = String(b.key || '').slice(0, 60); if (key.length < 8) throw new Bad('Please try again.');
        const same = db.ordersBy({ phone }).find(o => o.key === key); if (same) return same; // a double tap is one order
        for (const o of db.ordersBy({ phone, status: 'pending' })) drop(o, 'replaced');
        const s = db.settings(), q = quote(b.items, shelf(s), s), a = checkAddress(b.address), pay = b.pay === 'cod' ? 'cod' : 'online';
        if (q.errors.length) throw new Bad(q.errors.join(' '), 409, { stale: true });
        if (!q.lines.length) throw new Bad('Your bag is empty.');
        if (!a.ok) throw new Bad('Please check the address.', 422, { fields: a.errors });
        if (pay === 'cod' && !q.cod) throw new Bad('This order is above the cash on delivery limit. Please pay online.');
        if (pay === 'online' && !online) throw new Bad('Online payment is not open yet. Please choose cash on delivery.');
        if (Math.round(+b.expect) !== q.total) throw new Bad('A price has changed. Please check the new total and try again.', 409, { stale: true });
        move(q.lines, -1);
        const o = { no: 'AJ-' + db.nextNo(), at: iso(), phone, pay, lines: q.lines, sub: q.sub, ship: q.ship, total: q.total, gst: s.gst, address: a.value, key, log: [] };
        if (pay === 'online') o.holdTill = iso(now() + s.holdMin * 6e4);
        step(o, pay === 'cod' ? 'placed' : 'pending'); db.saveOrder(o); return o;
      });
    },
    // Called only after Razorpay confirms the money. Safe to call twice.
    paid(no, payId) {
      return db.tx(() => {
        const o = need(no);
        if (o.paidId === payId || o.extraPay?.includes(payId)) return o;
        if (o.paidId) { o.extraPay = [...(o.extraPay || []), payId]; db.saveOrder(o); return o; } // paid twice: shown to the shop for refund
        o.paidId = payId; o.paidAt = iso();
        if (o.status === 'pending') step(o, 'placed', 'paid');
        else { // the hold had ended: take the stock again if it is still there
          for (const x of db.ordersBy({ phone: o.phone, status: 'pending' })) drop(x, 'replaced');
          if (o.why !== 'shop' && enough(o.lines)) { move(o.lines, -1); delete o.why; step(o, 'placed', 'paid after the hold ended'); } else step(o, 'refund', 'paid, but no stock left');
        }
        db.saveOrder(o); return o;
      });
    },
    payable(no, phone) { shop.expire(); const o = need(no); if (o.phone !== phone) throw new Bad('We could not find that order.', 404); if (o.status !== 'pending') throw new Bad(o.status === 'cancelled' ? 'The hold on these pieces has ended. Please order again.' : 'This order is already paid.', 409); return o; },
    mine: phone => db.ordersBy({ phone }).filter(o => !(o.status === 'cancelled' && ['expired', 'replaced'].includes(o.why))).map(customer),
    track(no, phone) { const o = db.order(String(no || '').trim().toUpperCase()); if (!o || o.phone !== phone10(phone)) throw new Bad('No order matches that number and phone.', 404); return customer(o); },
    issue(no, phone, text) { return db.tx(() => { const o = need(no); if (o.phone !== phone) throw new Bad('We could not find that order.', 404); if (!canReport(o, now())) throw new Bad('Problems can be reported within 48 hours of delivery.'); text = String(text || '').trim().slice(0, 600); if (text.length < 5) throw new Bad('Please tell us what is wrong.'); o.issue = { at: iso(), text }; db.saveOrder(o); return customer(o); }); },
    customer,
    // ---- shop manager
    orders: () => db.ordersBy({}),
    act(no, b) {
      return db.tx(() => {
        const o = need(no), A = b.action, at = (...x) => { if (!x.includes(o.status)) throw new Bad(`This order is already “${o.status}”. Refresh the list.`, 409); };
        if (A === 'packed') { at('placed'); if (Array.isArray(b.codes)) { const t = tally(o.lines, b.codes.slice(0, 500), db.products()); if (t.wrong || !t.all) throw new Bad(t.wrong || 'Some pieces of this order are not scanned yet.', 409); o.checked = iso(); } step(o, 'packed', o.checked ? 'every piece scanned' : 'without scanning'); }
        else if (A === 'shipped') { at('placed', 'packed'); o.awb = String(b.awb || o.awb || '').trim().slice(0, 40); o.courier = String(b.courier || o.courier || '').trim().slice(0, 60); if (!o.awb) throw new Bad('Enter the tracking number.'); step(o, 'shipped'); }
        else if (A === 'delivered') { at('shipped'); o.deliveredAt = iso(); step(o, 'delivered'); }
        else if (A === 'cancel') { at('pending', 'placed', 'packed'); move(o.lines, 1); o.why = 'shop'; step(o, o.paidId ? 'refund' : 'cancelled', 'by the shop'); }
        else if (A === 'back') { at('shipped'); move(o.lines, 1); o.why = 'shop'; step(o, o.paidId ? 'refund' : 'cancelled', 'came back undelivered'); }
        else if (A === 'refund') { at('delivered'); if (o.issue) o.issue.closed = iso(); step(o, 'refund', 'faulty or wrong piece'); }
        else if (A === 'settled') { at('delivered'); if (!o.issue) throw new Bad('Nothing was reported on this order.'); o.issue.closed = iso(); o.log.push({ at: iso(), status: o.status, note: 'replaced or settled' }); }
        else if (A === 'refunded') { at('refund'); step(o, 'refunded'); }
        else throw new Bad('Unknown action.');
        db.saveOrder(o); return o;
      });
    },
    saveProduct(b) {
      return db.tx(() => {
        const t = (k, n) => String(b[k] ?? '').trim().replace(/[|\s]+/g, ' ').slice(0, n), num = (k, lo, hi, what) => { const v = +b[k]; if (b[k] === '' || !Number.isFinite(v) || v < lo || v > hi) throw new Bad(`Check the ${what}.`, 422, { fields: { [k]: `Between ${lo} and ${hi}` } }); return v; };
        const old = b.slug ? db.product(String(b.slug)) : null; if (b.slug && !old) throw new Bad('That piece was not found.', 404);
        const name = t('name', 80); if (name.length < 3) throw new Bad('Give the piece a name.', 422, { fields: { name: 'At least 3 letters' } });
        if (!catOf(db.settings(), b.cat)) throw new Bad('Choose a category.');
        const img = String(b.img || old?.img || ''); if (!/^(img|uploads)\/[\w-]+\.(jpg|png|webp)$/.test(img) && !/^data:image\/(jpeg|png|webp);base64,/.test(img)) throw new Bad('Add a photo first.');
        const stock = Math.round(num('stock', 0, 9999, 'stock'));
        const sku = t('sku', 40).toUpperCase().replace(/\s+/g, '-') || old?.sku || 'A925-' + (Math.max(100, ...db.products().map(x => +/^A925-(\d{1,8})$/.exec(x.sku)?.[1] || 0)) + 1);
        if (!/^[A-Z0-9][A-Z0-9.-]{2,23}$/.test(sku) || /^AJ-\d+$/.test(sku)) throw new Bad('The item code can have 3 to 24 letters, numbers and hyphens.', 422, { fields: { sku: 1 } });
        const twin = db.products().find(x => x.slug !== old?.slug && x.sku.toUpperCase() === sku); if (twin) throw new Bad(`${sku} is already the code of ${twin.name}. Every piece needs its own.`, 422, { fields: { sku: 1 } });
        const p = {
          ...(old || {}), sku, name, cat: b.cat, price: Math.round(num('price', 1, 1000000, 'price')), weight: b.weight === '' || b.weight == null ? 0 : num('weight', 0, 2000, 'weight'),
          stone: t('stone', 60) || 'No stone', finish: t('finish', 40), size: t('size', 80), desc: t('desc', 400), live: !!b.live, img, tags: ['gift', 'new', 'work', 'daily', 'party', 'festive'].filter(k => b.tags?.includes(k)),
          stock: old && Number.isFinite(+b.stockWas) ? Math.max(0, old.stock + stock - +b.stockWas) : stock, // keeps sales made while the form was open
        };
        if (!old) { const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'piece'; let slug = base, i = 2; while (db.product(slug)) slug = base + '-' + i++; p.slug = slug; }
        // a slip such as 169 for 1,699 has to be confirmed
        if (old && !b.sure && (p.price < old.price / 2 || p.price > old.price * 3)) throw new Bad(`That is ${inr(p.price)} instead of ${inr(old.price)}. Save again if it is right.`, 409, { sure: true });
        if (old && old.img !== img) p.spin = ''; // the turning pictures belong to the old photo
        db.saveProduct(p); return p;
      });
    },
    // ---- categories: save, up, down, remove. The address of a category never changes, so links and pieces stay with it.
    category(b) {
      return db.tx(() => {
        const s = db.settings(), l = cats(s).map(x => ({ ...x })), i = l.findIndex(x => x.id === b.id), old = l[i]; if (b.id && !old) throw new Bad('That category was not found. Refresh the page.', 404);
        if (b.action === 'up' || b.action === 'down') { const j = i + (b.action === 'up' ? -1 : 1); if (old && l[j]) [l[i], l[j]] = [l[j], l[i]]; }
        else if (b.action === 'remove') {
          if (!old) throw new Bad('Choose a category.'); if (l.length < 2) throw new Bad('Keep at least one category.');
          const own = db.products().filter(p => p.cat === old.id); if (own.length) { if (b.to === old.id || !l.some(x => x.id === b.to)) throw new Bad('Choose where its pieces should go.', 422); for (const p of own) db.saveProduct({ ...p, cat: b.to }); }
          l.splice(i, 1);
        } else if (b.action === 'save') {
          const name = String(b.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40), img = String(b.img || old?.img || ''); if (name.length < 2) throw new Bad('Give the category a name.', 422);
          if (l.some(x => x !== old && x.name.toLowerCase() === name.toLowerCase())) throw new Bad('Another category already has that name.', 422);
          if (!/^(img|uploads)\/[\w-]+\.(jpg|png|webp)$/.test(img) && !/^data:image\/(jpeg|png|webp);base64,/.test(img)) throw new Bad('Add a picture first.', 422);
          const x = { id: old?.id, name, img, hue: /^c[1-7]$/.test(b.hue) ? b.hue : old?.hue || 'c1', live: !!b.live };
          if (old) l[i] = x; else { if (l.length >= 30) throw new Bad('A shop can have up to 30 categories.'); const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category'; let id = base, n = 2; while (l.some(y => y.id === id)) id = base + '-' + n++; x.id = id; l.push(x); }
        } else throw new Bad('Unknown action.');
        s.cats = l; db.saveSettings(s); return l;
      });
    },
    saveSettings(b) {
      return db.tx(() => {
        const s = { ...db.settings() }, N = { gst: [0, 28], codLimit: [0, 200000], shipFee: [0, 5000], freeAbove: [0, 1000000] };
        for (const [k, [lo, hi]] of Object.entries(N)) if (k in b) { const v = +b[k]; if (b[k] === '' || !Number.isFinite(v) || v < lo || v > hi) throw new Bad(`Check the number: it should be between ${lo} and ${hi}.`, 422, { fields: { [k]: 1 } }); s[k] = v; }
        for (const k of ['seasonTitle', 'legalName', 'address', 'phone', 'whatsapp', 'email', 'gstin', 'officer']) if (k in b) s[k] = String(b[k] ?? '').trim().slice(0, 200);
        if (s.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(s.gstin = s.gstin.toUpperCase())) throw new Bad('Check the GSTIN: it has 15 characters.', 422);
        if (THEMES.some(x => x[0] === b.theme)) s.theme = b.theme;
        if (!s.seasonTitle) s.seasonTitle = 'Gifts';
        db.saveSettings(s); return s;
      });
    },
  };
  return shop;
}
// ---- in-memory store, for the preview and quick tests
export function memoryDb(products, settings, saved) {
  let d = saved || { products: structuredClone(products), settings: { ...settings }, orders: [], no: 1000 };
  const c = structuredClone, db = {
    products: () => c(d.products), product: k => { const p = d.products.find(x => x.slug === k); return p && c(p); }, saveProduct: p => { const i = d.products.findIndex(x => x.slug === p.slug); i < 0 ? d.products.unshift(c(p)) : d.products[i] = c(p); },
    settings: () => c(d.settings), saveSettings: s => { d.settings = c(s); }, nextNo: () => ++d.no,
    order: no => { const o = d.orders.find(x => x.no === no); return o && c(o); }, saveOrder: o => { const i = d.orders.findIndex(x => x.no === o.no); i < 0 ? d.orders.unshift(c(o)) : d.orders[i] = c(o); },
    ordersBy: f => c(d.orders.filter(o => Object.entries(f).every(([k, v]) => o[k] === v))),
    tx: fn => { const was = c(d); try { return fn(); } catch (e) { d = was; throw e; } }, dump: () => d,
  }; return db;
}
