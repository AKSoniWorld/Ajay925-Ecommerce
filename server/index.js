// Ajay 925 web server. No packages to install: plain Node.js 22.
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cfg } from './config.js';
import { openDb } from './store.js';
import { makeShop, Bad } from '../public/js/shop.js';
import { render, meta, phone10, price, esc } from '../public/js/core.js';
import { readCode } from '../public/js/qr.js';
import * as X from './services.js';
const PUB = join(dirname(fileURLToPath(import.meta.url)), '../public'), sha = t => createHash('sha256').update(t).digest('hex');
const db = openDb(cfg.data, cfg.samples), shop = makeShop(db), https = cfg.site.startsWith('https');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html' };
const SAFE = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY', 'permissions-policy': 'camera=(self), microphone=(), geolocation=()', ...(https ? { 'strict-transport-security': 'max-age=31536000' } : {}),
  'content-security-policy': "default-src 'self'; script-src 'self' https://*.razorpay.com; frame-src https://*.razorpay.com; connect-src 'self' https://*.razorpay.com; img-src 'self' data: blob: https://*.razorpay.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'self' https://*.razorpay.com; frame-ancestors 'none'; object-src 'none'",
};
const send = (q, r, code, body, type = 'application/json', head = {}) => {
  let b = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); const h = { ...SAFE, 'content-type': type + (/^text|json|xml/.test(type) ? '; charset=utf-8' : ''), 'cache-control': 'no-store', ...head };
  if (b.length > 900 && /^text|json|xml/.test(type) && /gzip/.test(q.headers['accept-encoding'] || '')) { b = gzipSync(b); h['content-encoding'] = 'gzip'; h.vary = 'accept-encoding'; }
  r.writeHead(code, { ...h, 'content-length': b.length }); r.end(q.method === 'HEAD' ? undefined : b);
};
const read = (q, max) => new Promise((ok, no) => { const a = []; let n = 0; q.on('data', d => { n += d.length; if (n > max) { no(new Bad('That is too large.', 413)); q.destroy(); } else a.push(d); }); q.on('end', () => ok(Buffer.concat(a))); q.on('error', no); });
const ip = q => cfg.proxy ? String(q.headers['x-forwarded-for'] || '').split(',').pop().trim() || q.socket.remoteAddress : q.socket.remoteAddress;

// ---- sign-in: a code by SMS, then a private cookie. The manager has a user ID and password with a cookie of its own; without a
// password in .env, the shop's phone number opens the manager instead. Both ways the manager signs in again after 12 hours.
const cookie = (q, n = 's925') => new RegExp(`(?:^|;\\s*)${n}=([\\w-]{43})(?:;|$)`).exec(q.headers.cookie || '')?.[1];
const PW = cfg.manager.on, login = (u, p) => sha(JSON.stringify([u, p])), RIGHT = login(cfg.manager.user, cfg.manager.pass), BOSS = '@' + RIGHT.slice(0, 32); // a new password ends every older manager sign-in
const find = t => t && db.one('SELECT * FROM session WHERE hash=? AND till>?', sha(t), Date.now());
const who = q => { const s = find(cookie(q)), me = s && s.phone[0] !== '@' ? s.phone : ''; return { me, admin: PW ? find(cookie(q, 'm925'))?.phone === BOSS : cfg.managers.includes(me) && Date.now() - s.at < 432e5 }; };
const setCookie = (v, age, n = 's925', site = 'Lax') => ({ 'set-cookie': `${n}=${v}; Path=/; HttpOnly; SameSite=${site}; Max-Age=${age}${https ? '; Secure' : ''}` });
const begin = (who, ms) => { const t = randomBytes(32).toString('base64url'), now = Date.now(); db.run('INSERT INTO session VALUES(?,?,?,?)', sha(t), who, now, now + ms); return t; };
const ONLINE = cfg.online, TEXTS = cfg.sms === 'msg91' && !!cfg.msg91.shipped, pins = new Map();
// Ask the courier before taking an order it cannot deliver. If Shiprocket is down, the order still goes through.
const reach = async (pin, cod) => {
  if (!cfg.courier || !/^[1-9]\d{5}$/.test(pin || '')) return; let r = pins.get(pin); if (!r || r.at < Date.now() - 216e5) { try { r = { ...await X.checkPin(pin), at: Date.now() }; } catch { return; } if (pins.size > 5000) pins.clear(); pins.set(pin, r); }
  if (!r.ok) throw new Bad(`Sorry, no courier reaches ${pin} yet.`); if (cod && !r.cod) throw new Bad(`Cash on delivery is not available at ${pin}. Please pay online.`);
};
const rzFor = async o => { // one Razorpay order per shop order, made once
  if (!o.rzId) { const r = await X.newPayment(o); o = db.tx(() => { const n = db.order(o.no); n.rzId ||= r.id; db.saveOrder(n); return n; }); } return { key: cfg.rz.id, id: o.rzId, amount: o.total * 100 };
};
const settle = async (o, payId) => { if (!await X.settled(o, payId)) throw new Bad('The payment is not complete yet. If money was taken, it will show here in a few minutes.', 409); const was = db.order(o.no).status, n = shop.paid(o.no, payId); if (n.status === 'placed' && was !== 'placed') X.notify(n, 'placed'); return n; };

const api = {
  'GET shop': c => ({ ...shop.view(ONLINE, TEXTS), me: c.me, admin: c.admin, pw: PW }),
  'POST otp': async c => {
    const p = phone10(c.b.phone); if (!p) throw new Bad('Enter a 10-digit mobile number.');
    if (!db.allow('ip:' + c.ip, 15, 36e5) || !db.allow('day:' + p, 10, 864e5)) throw new Bad('Too many codes were asked for. Please try again later.', 429); if (!db.allow('ph:' + p, 1, 3e4)) throw new Bad('Please wait 30 seconds before asking for another code.', 429);
    const code = String(randomInt(1e6)).padStart(6, '0'); db.run('INSERT INTO otp VALUES(?,?,0,?) ON CONFLICT(phone) DO UPDATE SET hash=excluded.hash, tries=0, till=excluded.till', p, sha(p + code), Date.now() + 6e5); await X.sendOtp(p, code); return { message: `Code sent to ${p}. It works for 10 minutes.` };
  },
  'POST verify': c => {
    const p = phone10(c.b.phone), o = p && db.one('SELECT * FROM otp WHERE phone=? AND till>?', p, Date.now()); if (!o) throw new Bad('That code has expired. Please ask for a new one.');
    if (o.tries >= 5) throw new Bad('Too many wrong tries. Please ask for a new code.', 429); db.run('UPDATE otp SET tries=tries+1 WHERE phone=?', p);
    if (!timingSafeEqual(Buffer.from(o.hash), Buffer.from(sha(p + String(c.b.code || '').trim())))) throw new Bad('That code is not right. Please check the SMS.');
    db.run('DELETE FROM otp WHERE phone=?', p); c.head = setCookie(begin(p, 60 * 864e5), 60 * 86400); return { me: p, admin: PW ? c.admin : cfg.managers.includes(p) };
  },
  'POST manager': c => {
    if (!PW) throw new Bad('Password sign-in is not set up.', 404); if (!db.allow('mg:' + c.ip, 10, 9e5)) throw new Bad('Too many tries. Please wait 15 minutes.', 429);
    if (!timingSafeEqual(Buffer.from(login(String(c.b.user || '').trim().toLowerCase(), String(c.b.password || ''))), Buffer.from(RIGHT))) throw new Bad('That user ID or password is not right.');
    c.head = setCookie(begin(BOSS, 432e5), 43200, 'm925', 'Strict'); return { admin: true };
  },
  'POST manager/out': c => { const t = cookie(c.q, 'm925'); if (t) db.run('DELETE FROM session WHERE hash=?', sha(t)); c.head = setCookie('', 0, 'm925', 'Strict'); return {}; },
  'POST logout': c => { const t = cookie(c.q); if (t) db.run('DELETE FROM session WHERE hash=?', sha(t)); c.head = setCookie('', 0); return {}; },
  'GET orders': c => ({ orders: shop.mine(c.user()) }),
  'POST order': async c => { c.user(); await reach(c.b.address?.pin, c.b.pay === 'cod'); const again = db.one('SELECT 1 x FROM orders WHERE phone=? AND key=?', c.me, String(c.b.key || '')), o = shop.place(c.user(), c.b, ONLINE), rz = o.status === 'pending' ? await rzFor(o) : null; if (o.pay === 'cod' && !again) X.notify(o, 'placed'); return { order: shop.customer(o), rz }; },
  'POST repay': async c => { const o = shop.payable(c.b.no, c.user()); return { order: shop.customer(o), rz: await rzFor(o) }; },
  'POST pay': async c => { const o = db.order(String(c.b.no)); if (!o || o.phone !== c.user() || !o.rzId) throw new Bad('We could not find that order.', 404); if (!X.goodCheckout(o.rzId, c.b.razorpay_payment_id, c.b.razorpay_signature)) throw new Bad('The payment could not be confirmed.'); return { order: shop.customer(await settle(o, String(c.b.razorpay_payment_id))) }; },
  'POST track': c => { if (!db.allow('tr:' + c.ip, 20, 36e5)) throw new Bad('Too many tries. Please wait an hour.', 429); return { order: shop.track(c.b.no, c.b.phone) }; },
  'POST issue': c => ({ order: shop.issue(c.b.no, c.user(), c.b.text) }),
  'GET pin': async c => { if (!db.allow('pin:' + c.ip, 60, 36e5)) throw new Bad('Too many checks. Please try later.', 429); if (!cfg.courier) return { message: `We courier across India. Delivery to ${c.pin} is confirmed when you order.` }; const r = await X.checkPin(c.pin); return { message: r.ok ? `We deliver to ${c.pin}${r.days ? ` in about ${r.days} ${r.days === 1 ? 'day' : 'days'} after we send it` : ''}. ${r.cod ? 'Cash on delivery is available.' : 'Online payment only.'}` : `Sorry, no courier reaches ${c.pin} yet.` }; },
  'GET admin/all': () => ({ orders: shop.orders(), products: db.products(), settings: db.settings(), courier: cfg.courier }),
  'POST admin/order': c => { const o = shop.act(c.b.no, c.b); if (c.b.action === 'shipped') X.notify(o, 'shipped'); return { order: o }; },
  'POST admin/book': async c => {
    if (!cfg.courier) throw new Bad('Shiprocket is not set up yet.'); if (busy.has(c.b.no)) throw new Bad('This order is already being booked.', 409); busy.add(c.b.no);
    try {
      let o = db.order(String(c.b.no)); if (!o || !['placed', 'packed'].includes(o.status)) throw new Bad('Only an order waiting to be sent can be booked.', 409); const email = db.settings().email; if (!o.address.email && !email) throw new Bad('Add the shop’s email in Shop details first. Shiprocket needs it.');
      if (!o.shipmentId) { const s = await X.makeShipment(o, email); o = db.tx(() => { const n = { ...db.order(o.no), ...s }; db.saveOrder(n); return n; }); }
      const b = await X.bookCourier(o.shipmentId), n = shop.act(o.no, { action: 'shipped', ...b }); X.notify(n, 'shipped'); return { message: `${b.courier || 'Courier'} booked, tracking ${b.awb}.${b.pickup ? '' : ' Ask for the pickup in Shiprocket.'}` };
    } finally { busy.delete(c.b.no); }
  },
  'POST admin/product': c => { if (/^data:/.test(c.b.img || '')) throw new Bad('Add the photo again.'); return { product: shop.saveProduct(c.b) }; },
  'POST admin/category': c => { if (/^data:/.test(c.b.img || '')) throw new Bad('Add the picture again.'); return { cats: shop.category(c.b) }; },
  'POST admin/settings': c => ({ settings: shop.saveSettings(c.b) }),
  'POST admin/photo': c => { const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(c.b.data || ''), b = m && Buffer.from(m[2], 'base64'), is = b && (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'jpeg' : b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? 'png' : b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12) === 'RIFFWEBP' ? 'webp' : ''); if (!is || is !== m[1]) throw new Bad('That is not a photo.'); const f = sha(b).slice(0, 24) + (is === 'jpeg' ? '.jpg' : '.' + is); writeFileSync(join(cfg.data, 'uploads', f), b); return { img: 'uploads/' + f }; },
};
const busy = new Set(), hooks = {
  async razorpay(q, raw) {
    if (!ONLINE || !X.goodHook(raw, q.headers['x-razorpay-signature'] || '')) throw new Bad('Bad signature.', 401); const e = JSON.parse(raw), p = e.payload?.payment?.entity;
    if (['payment.captured', 'payment.authorized', 'order.paid'].includes(e.event) && p?.order_id) { const o = db.byRz(p.order_id); if (o && o.paidId !== p.id) await settle(o, p.id).catch(x => { if (x.code >= 500) throw x; console.error('Payment', p.id, x.message); }); }
  },
  courier(q, raw) { if (!cfg.sr.hook || sha(q.headers['x-api-key'] || '') !== sha(cfg.sr.hook)) throw new Bad('Bad key.', 401); const e = JSON.parse(raw), o = db.byAwb(String(e.awb || '')); if (o?.status === 'shipped' && /^delivered$/i.test(e.current_status || '')) shop.act(o.no, { action: 'delivered' }); },
};
// ---- pages: complete HTML from the server, so search engines and slow phones see the shop at once
const shell = c => {
  const m = meta(c), url = cfg.site + (c.route === 'home' ? '/' : '/' + c.route), hide = /^(bag|search|saved|checkout|account|done|track|manager)/.test(c.route), ld = m.p && { '@context': 'https://schema.org', '@type': 'Product', name: m.p.name, sku: m.p.sku, description: m.p.desc, image: cfg.site + '/' + m.p.img, brand: { '@type': 'Brand', name: 'Ajay 925' }, material: '925 sterling silver', offers: { '@type': 'Offer', url, priceCurrency: 'INR', price: price(m.p, c.s).total, availability: 'https://schema.org/' + (m.p.stock > 0 ? 'InStock' : 'OutOfStock') } };
  return `<!DOCTYPE html><html lang="en-IN" data-look="${esc(c.s.theme || 'light')}"><head><meta charset="utf-8"><title>${esc(m.title)}</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(m.desc)}"><link rel="canonical" href="${esc(url)}">${hide ? '<meta name="robots" content="noindex">' : ''}<meta property="og:title" content="${esc(m.title)}"><meta property="og:description" content="${esc(m.desc)}"><meta property="og:image" content="${esc(cfg.site + '/' + m.img)}"><meta property="og:url" content="${esc(url)}"><meta name="theme-color" content="#ffffff"><link rel="icon" href="/img/icon.png"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zalando+Sans+Expanded:wght@500;600;700&family=Zalando+Sans:wght@400;500;600;700&display=swap"><link rel="stylesheet" href="/css/shop.css">${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}</head><body><div id="app">${render(c)}</div><div id="toast" role="status" hidden></div><script type="module" src="/js/live.js"></script></body></html>`;
};
const file = (q, r, path, fresh) => { let b, s; try { s = statSync(path); if (!s.isFile()) return false; } catch { return false; } const tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`; if (q.headers['if-none-match'] === tag) { r.writeHead(304, { etag: tag }); r.end(); return true; } b = readFileSync(path); send(q, r, 200, b, MIME[extname(path)] || 'application/octet-stream', { etag: tag, 'cache-control': fresh }); return true; };

export const server = http.createServer(async (q, r) => {
  try {
    let path; try { path = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { throw new Bad('Bad address.'); }
    if (path === '/health') return send(q, r, 200, { ok: true, products: db.products().length });
    const hook = path.match(/^\/api\/hook\/(razorpay|courier)$/); if (hook && q.method === 'POST') { await hooks[hook[1]](q, (await read(q, 1e6)).toString()); return send(q, r, 200, { ok: true }); }
    if (path.startsWith('/api/')) {
      let k = q.method + ' ' + path.slice(5); const pin = k.match(/^GET pin\/([1-9]\d{5})$/); if (pin) k = 'GET pin'; const f = Object.hasOwn(api, k) && api[k]; if (!f) throw new Bad('Not found.', 404);
      const u = who(q), c = { ...u, q, ip: ip(q), pin: pin?.[1], b: {}, user() { if (!u.me) throw new Bad('Please verify your phone number.', 401, { signin: true }); return u.me; } };
      if (q.method === 'POST') { const from = q.headers.origin; if (!/^application\/json/.test(q.headers['content-type'] || '') || from && URL.parse(from)?.host !== q.headers.host) throw new Bad('Not allowed.', 403); }
      if (path.startsWith('/api/admin/') && !u.admin) throw new Bad('Please sign in to the shop manager again.', 403);
      if (q.method === 'POST') { try { c.b = JSON.parse((await read(q, path === '/api/admin/photo' ? 4e6 : 6e4)).toString() || '{}'); } catch (e) { throw e instanceof Bad ? e : new Bad('Bad request.'); } if (!c.b || typeof c.b !== 'object') throw new Bad('Bad request.'); }
      return send(q, r, 200, await f(c), undefined, c.head);
    }
    if (!['GET', 'HEAD'].includes(q.method)) throw new Bad('Not allowed.', 405);
    if (/^\/(js|css|img)\//.test(path)) { if (path.includes('\0') || path.endsWith('demo.js') || !file(q, r, join(PUB, normalize(path)), /^\/img/.test(path) ? 'public, max-age=604800' : 'no-cache')) throw new Bad('Not found.', 404); return; }
    if (path.startsWith('/uploads/')) { if (!/^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp)$/.test(path) || !file(q, r, join(cfg.data, path), 'public, max-age=31536000, immutable')) throw new Bad('Not found.', 404); return; }
    if (/^\/q\//i.test(path)) { const h = readCode(path, shop.view().products), to = h.order ? '/track' : h.p ? '/p-' + h.p.slug : '/'; r.writeHead(302, { ...SAFE, location: to, 'cache-control': 'no-store' }); return r.end(); } // a label opened with any phone camera
    if (path === '/robots.txt') return send(q, r, 200, `User-agent: *\nDisallow: /api/\nDisallow: /manager\nDisallow: /q/\nSitemap: ${cfg.site}/sitemap.xml\n`, 'text/plain');
    const v = shop.view(ONLINE, TEXTS);
    if (path === '/sitemap.xml') return send(q, r, 200, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', 'all', 'gifts', 'w-work', 'w-daily', 'w-party', 'w-festive', ...v.settings.cats.map(x => 'c-' + x.id), ...v.products.map(p => 'p-' + p.slug)].map(x => `<url><loc>${cfg.site}/${x}</loc></url>`).join('')}</urlset>`, 'application/xml');
    const route = path.slice(1).replace(/\/$/, '') || 'home', c = { products: v.products, s: v.settings, me: '', bag: [], saved: [], ui: {}, root: '/', href: x => x === 'home' ? '/' : '/' + x, route };
    const found = /^(home|all|gifts|search|saved|w-(work|daily|party|festive)|bag|checkout|done|account|track|manager(-pieces|-categories|-labels|-shop)?|info-(returns|delivery|care|privacy|terms|contact))$/.test(route) || route.startsWith('c-') && v.settings.cats.some(x => x.id === route.slice(2)) || route.startsWith('p-') && v.products.some(p => p.slug === route.slice(2));
    if (route.startsWith('manager')) c.manager = () => '<p class="wrap">Opening the shop manager</p>';
    send(q, r, found ? 200 : 404, shell(found ? c : { ...c, route: 'missing' }), 'text/html');
  } catch (e) {
    const code = e instanceof Bad ? e.code : 500; if (code === 500) console.error(e); if (r.headersSent) return r.destroy();
    send(q, r, code, { error: code === 500 ? 'Something went wrong. Please try again.' : e.message, ...(e.extra || {}) });
  }
});
server.requestTimeout = 3e4; server.keepAliveTimeout = 125e3; // longer than Caddy keeps a connection (2 minutes), so an order is never sent into one that is just closing
const tick = () => { try { const n = shop.expire(); if (n) console.log(n, 'unpaid order(s) released'); db.clean(); db.backup(); } catch (e) { console.error('Housekeeping', e); } };
const timer = setInterval(tick, 6e4); timer.unref(); tick();
server.listen(cfg.port, () => console.log(`Ajay 925 is running at ${cfg.site} (port ${cfg.port}). Online payment: ${ONLINE ? 'on' : 'off'}. SMS: ${cfg.sms}. Courier: ${cfg.courier ? 'on' : 'off'}. Manager sign-in: ${PW ? 'password' : cfg.managers.length ? 'SMS code' : 'not set up'}.`));
if (cfg.manager.pass && !PW) console.error('MANAGER_PASSWORD is shorter than 10 characters, so it is not used.');
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
