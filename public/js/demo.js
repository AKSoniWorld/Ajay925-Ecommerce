// Preview only: the same shop rules, run in memory. No SMS, payment or courier is contacted.
import { start } from './app.js';
import { PRODUCTS, SETTINGS } from './data.js';
import { makeShop, memoryDb, upgrade, Bad } from './shop.js';
import { phone10 } from './core.js';
const boot = saved => {
  saved.db?.products.forEach(p => { p.img = p.img.replace(/^(img\/.+)\.jpg$/, '$1.webp'); upgrade(p, saved.db.settings); }); // a page left open from an older version
  let look = 'light'; try { look = localStorage.getItem('a925-colours') || look; } catch { } if (saved.db) saved.db.settings.theme = look;
  const seed = { ...SETTINGS, theme: look }, db = memoryDb(PRODUCTS, seed, saved.db), shop = makeShop(db); let me = saved.me || '', boss = !!saved.boss;
  if (!saved.db) for (const [items, address, phone, pay, end] of [
    [[{ slug: 'infinity-mangalsutra', qty: 1 }], { name: 'Sample customer', line1: '14 Sample Road', line2: 'Lalpur', city: 'Ranchi', state: 'Jharkhand', pin: '834001' }, '9000000001', 'cod', []],
    [[{ slug: 'pave-heart-pendant', qty: 1 }, { slug: 'blossom-studs', qty: 1 }], { name: 'Sample customer', line1: '7 Example Lane', city: 'Patna', state: 'Bihar', pin: '800001' }, '9000000002', 'online', ['packed']],
  ]) { const { quote } = window.a925core, o = shop.place(phone, { items, address, pay, key: 'sample-' + phone, expect: quote(items, db.products(), db.settings()).total }); if (pay === 'online') shop.paid(o.no, 'pay_sample'); for (const action of end) shop.act(o.no, { action }); }
  const user = () => { if (!me) throw Object.assign(new Bad('Please verify your phone number.', 401), { extra: { signin: true } }); return me; };
  const manage = () => { if (!boss) throw new Bad('Please sign in to the shop manager again.', 403); };
  const on = {
    'GET shop': () => ({ ...shop.view(), me, admin: boss, pw: true }), 'GET orders': () => ({ orders: shop.mine(user()) }),
    'POST otp': () => ({ message: 'This preview sends no SMS. Use the code 925925.' }),
    'POST verify': b => { if (b.code !== '925925') throw new Bad('That code is not right. In this preview it is 925925.'); me = phone10(b.phone); return { me, admin: boss }; }, 'POST logout': () => { me = ''; return {}; },
    'POST order': b => { const o = shop.place(user(), b); return { order: shop.customer(o), rz: o.status === 'pending' ? { no: o.no, amount: o.total } : null }; },
    'POST pay': b => ({ order: shop.customer(shop.paid(b.no, b.razorpay_payment_id)) }), 'POST repay': b => { const o = shop.payable(b.no, user()); return { order: shop.customer(o), rz: { no: o.no, amount: o.total } }; },
    'POST track': b => ({ order: shop.track(b.no, b.phone) }), 'POST issue': b => ({ order: shop.issue(b.no, user(), b.text) }),
    'POST manager': b => { if (String(b.user).trim().toLowerCase() !== 'admin' || b.password !== 'demo925') throw new Bad('That user ID or password is not right.'); boss = true; return { admin: true }; }, 'POST manager/out': () => { boss = false; return {}; },
    'GET admin/all': () => { manage(); return { orders: shop.orders(), products: db.products(), settings: db.settings(), courier: true }; }, 'POST admin/order': b => ({ order: shop.act(b.no, b) }),
    'POST admin/book': b => { shop.act(b.no, { action: 'shipped', awb: 'SAMPLE' + String(Date.now()).slice(-7), courier: 'Sample courier' }); return { message: 'In the live shop this books the courier in Shiprocket.' }; },
    'POST admin/category': b => { manage(); return { cats: shop.category(b) }; }, 'POST admin/product': b => ({ product: shop.saveProduct(b) }), 'POST admin/settings': b => { const settings = shop.saveSettings(b); try { localStorage.setItem('a925-colours', settings.theme); } catch { } return { settings }; }, 'POST admin/photo': b => ({ img: b.data }),
  };
  const api = async (m, path, body) => {
    const pin = path.match(/^pin\/(\d{6})$/); if (pin) return { message: `In the live shop, Shiprocket checks ${pin[1]} and shows the delivery days here.` };
    try { return structuredClone(on[m + ' ' + path](structuredClone(body || {}))); } catch (e) { throw Object.assign(Error(e.message), e.extra, { error: e.message }); }
  };
  api.pay = rz => new Promise((ok, no) => { const d = document.getElementById('payment'); d.querySelector('b').textContent = '₹' + rz.amount.toLocaleString('en-IN'); d.returnValue = ''; d.showModal(); d.onclose = () => d.returnValue === 'paid' ? ok({ razorpay_payment_id: 'pay_preview' + Date.now(), razorpay_signature: 'preview' }) : no(Error('closed')); });
  const routeOf = () => location.hash.slice(1) || 'home', href = r => '#' + r; let app;
  const go = r => { if (routeOf() === r) app.enter(); else location.hash = r; };
  start({ api, href, routeOf, go, demo: true, saved }).then(a => { app = a; window.claude?.hot?.snapshot(() => ({ ...a.snapshot(), db: db.dump(), me, boss })); });
  addEventListener('hashchange', () => app?.enter());
};
window.a925core = await import('./core.js');
const h = window.claude?.hot; h?.ready ? h.ready(d => boot(d || {})) : boot(h?.data ?? {});
