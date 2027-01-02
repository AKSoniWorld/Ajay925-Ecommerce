// Shared by the server and the browser: prices, order rules and page HTML. No network, no storage.
import { CATS } from './data.js';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
// ---- categories live in the shop's settings, so the manager can change them
export const cats = s => s.cats || CATS;
export const catOf = (s, id) => cats(s).find(x => x.id === id);
export const catName = (s, id) => catOf(s, id)?.name || 'Silver jewellery';
const hueOf = (s, id) => catOf(s, id)?.hue || 'c1';
const short = (s, id) => { const n = catOf(s, id)?.name, d = CATS.find(x => x.id === id); return n && n === d.name ? { necklaces: 'Necklaces', mens: 'Men' }[id] || n : n; }; // a tidy short name, until the shop picks its own
// Tiles on the home page: any number of categories fills the four columns without a gap
export function tiles(n) {
  if (n < 4) return [[], ['full'], ['big', 'big'], ['big', 'tall', 'tall']][n];
  const out = n === 5 ? ['big', '', '', '', ''] : ['big', '', 'tall', '']; let left = n - out.length; const rows = Math.ceil(left / 4);
  for (let i = 0; i < rows; i++) { const m = Math.ceil(left / (rows - i)); out.push(...m === 4 ? ['', '', '', ''] : m === 3 ? i % 2 ? ['', '', 'wide'] : ['', 'wide', ''] : ['wide', 'wide']); left -= m; } return out;
}
export const isPhoto = img => /^data:image\/jpeg|\.jpg$/.test(img); // a photo fills its tile; a cut-out stands on the tile colour
export const phone10 = s => { const d = String(s ?? '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, ''); return /^[6-9]\d{9}$/.test(d) ? d : ''; };
export const STATES = 'Andaman and Nicobar Islands,Andhra Pradesh,Arunachal Pradesh,Assam,Bihar,Chandigarh,Chhattisgarh,Dadra and Nagar Haveli and Daman and Diu,Delhi,Goa,Gujarat,Haryana,Himachal Pradesh,Jammu and Kashmir,Jharkhand,Karnataka,Kerala,Ladakh,Lakshadweep,Madhya Pradesh,Maharashtra,Manipur,Meghalaya,Mizoram,Nagaland,Odisha,Puducherry,Punjab,Rajasthan,Sikkim,Tamil Nadu,Telangana,Tripura,Uttar Pradesh,Uttarakhand,West Bengal'.split(',');
export const STATUS = { pending: 'Waiting for payment', placed: 'Order placed', packed: 'Packed', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled', refund: 'Refund on its way', refunded: 'Refunded' };

// ---- price: one fixed price for each piece, in whole rupees, GST included
export const price = p => Math.round(p.price);
// ---- sizes, the Indian way. A ring's size is its inside circumference in millimetres, less 40.
export const indian = s => String(s ?? '').replace(/\bUS (\d+(?:\.\d+)?)/g, (_, n) => String(Math.round(2.5535 * n - 3.51))); // the first version had US ring sizes
export const across = size => ((+size + 40) / Math.PI).toFixed(1); // mm straight across the inside of a ring
const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
export const SIZES = { one: ['One size', []], ring: ['Ring size (Indian)', seq(5, 32)], bangle: ['Bangle size (Indian)', ['2.2', '2.4', '2.6', '2.8', '2.10', '2.12']], length: ['Length in inches', ['6', '6.5', '7', '7.5', '8', '9', '10', '10.5', '11', '14', '16', '18', '20', '22', '24']], adjust: ['Adjustable', []], other: ['Other, type it', []] };
export const kindOf = s => !s ? 'one' : /^2\.\d{1,2}(, 2\.\d{1,2})*$/.test(s) ? 'bangle' : /^\d{1,2}(\.5)?(, \d{1,2}(\.5)?)*$/.test(s) ? 'ring' : /^[\d.]+ inch(, [\d.]+ inch)*$/.test(s) ? 'length' : s === 'Adjustable' ? 'adjust' : 'other';
const sizeName = s => ({ ring: 'Ring size (Indian)', bangle: 'Bangle size', length: 'Length' })[kindOf(s)] || 'Size';
export const sizes = p => p.size && p.size.includes(',') && !/adjust|pair/i.test(p.size) ? p.size.split(',').map(x => x.trim()) : [];
// ---- one place that decides what an order costs. The server always recalculates it.
export function quote(items, products, s) {
  const lines = [], errors = [];
  for (const it of Array.isArray(items) ? items.slice(0, 40) : []) {
    const p = products.find(x => x.slug === it.slug && x.live), qty = Math.floor(+it.qty);
    if (!p) { errors.push('One piece is no longer available.'); continue; }
    if (!(qty >= 1 && qty <= 10)) { errors.push(`Choose 1 to 10 of ${p.name}.`); continue; }
    const opts = sizes(p), size = opts.length ? (opts.includes(indian(it.size)) ? indian(it.size) : '') : (p.size || '');
    if (opts.length && !size) errors.push(`Choose a size for ${p.name}.`);
    lines.push({ slug: p.slug, sku: p.sku, name: p.name, img: p.img, size, qty, unit: price(p), weight: p.weight });
  }
  for (const p of products) { const n = lines.filter(l => l.slug === p.slug).reduce((a, l) => a + l.qty, 0); if (n > p.stock) errors.push(p.stock > 0 ? `Only ${p.stock} of ${p.name} left.` : `${p.name} is sold out.`); }
  const sub = lines.reduce((a, l) => a + l.unit * l.qty, 0), ship = !lines.length || sub >= s.freeAbove ? 0 : s.shipFee;
  return { lines, sub, ship, total: sub + ship, cod: sub + ship <= s.codLimit, errors };
}
export function checkAddress(a = {}) {
  const t = k => String(a[k] ?? '').trim().replace(/\s+/g, ' ').slice(0, 160), v = { name: t('name'), line1: t('line1'), line2: t('line2'), city: t('city'), state: t('state'), pin: t('pin'), email: t('email') }, e = {};
  if (v.name.length < 2) e.name = 'Enter your full name';
  if (v.line1.length < 5) e.line1 = 'Enter house number and street';
  if (v.city.length < 2) e.city = 'Enter your city or town';
  if (!STATES.includes(v.state)) e.state = 'Choose your state';
  if (!/^[1-9]\d{5}$/.test(v.pin)) e.pin = 'Enter a 6-digit PIN code';
  if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) e.email = 'Check the email address';
  return { value: v, errors: e, ok: !Object.keys(e).length };
}
// ---- icons
const I = d => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), user: I('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/>'), bag: I('<path d="M5 8h14l1 12.5H4z"/><path d="M8.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5"/>'),
  heart: I('<path d="M12 20s-7.8-4.6-7.8-10.3A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.8 2.3C19.8 15.4 12 20 12 20z"/>'), home: I('<path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z"/>'), grid: I('<path d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"/>'), gift: I('<path d="M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9C9 9 7.5 7.8 7.5 6.2S10.5 4 12 9c1.5-5 4.5-4.4 4.5-2.8S15 9 12 9z"/>'), plus: I('<path d="M12 5v14M5 12h14"/>'), shut: I('<path d="M6 6l12 12M18 6L6 18"/>'),
};
// ---- colour: every category owns one of the seven in the chosen set (css/shop.css)
// the last mark shows the set in the preview's quick picker
export const THEMES = [['light', 'Soft light', '#ffffff', '#f3d9e0', 1], ['mono', 'White and black', '#ffffff', '#000000', 1], ['blush', 'White, black and blush', '#000000', '#f3d8de', 1], ['wine', 'Wine and rose', '#6e1231', '#e8b4bc'], ['midnight', 'Midnight blue', '#12204a', '#bfd0ea'], ['emerald', 'Emerald and champagne', '#0b4a3c', '#dcc08a'], ['lavender', 'Lavender and plum', '#4b2a78', '#cdbbea'], ['bright', 'Bright festival', '#f7569b', '#f7b021']];
export const paintOf = h => `style="--c:var(--${h});--on:var(--${h.replace('c', 'o')})"`;
export const WEAR = [['work', 'Work', 'c5', 'office'], ['daily', 'Every day', 'c1', 'day'], ['party', 'Party', 'c3', 'party'], ['festive', 'Festive', 'c4', 'festive']];
// ---- pages. c = {products, s, href, root, bag, saved, me, ui}
const src = (c, p) => /^(https?:|data:image\/)/.test(p) ? p : c.root + p;
const pcs = n => `${n} ${n === 1 ? 'piece' : 'pieces'}`;
const heart = (c, p) => { const on = c.saved?.includes(p.slug); return `<button class="heart" data-do="save" data-slug="${p.slug}" aria-pressed="${!!on}" aria-label="${on ? 'Remove' : 'Save'} ${esc(p.name)}">${icon.heart}</button>`; };
export const card = (c, p) => `<article class="card" ${paintOf(hueOf(c.s, p.cat))}><a href="${c.href('p-' + p.slug)}"><img src="${esc(src(c, p.img))}" alt="" width="900" height="900" loading="lazy"><span class="nm">${esc(p.name)}</span><span class="pr">${inr(price(p))}</span>${p.stock < 1 ? '<b class="tag">Sold out</b>' : p.stock < 3 ? `<b class="tag">Only ${p.stock} left</b>` : ''}</a>${heart(c, p)}${p.stock > 0 ? `<button class="plus" data-do="quick" data-slug="${p.slug}" aria-label="Add ${esc(p.name)} to bag">${icon.plus}</button>` : ''}</article>`;
const grid = (c, l) => `<div class="mosaic">${l.map(p => card(c, p)).join('')}</div>`;
const rail = (c, l) => `<div class="rail scroll" tabindex="0" role="group" aria-label="Scroll sideways for more">${l.map(p => card(c, p)).join('')}</div>`;
export const BANDS = [['Under ₹1,000', 0, 999], ['₹1,000 to ₹2,000', 1000, 2000], ['₹2,000 to ₹3,000', 2001, 3000], ['Above ₹3,000', 3001, 1e9]];
const when = iso => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const live = c => c.products.filter(p => p.live);
export function find(l, q, s) {
  const words = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean).map(w => w.replace(/s$/, ''));
  return l.filter(p => { const t = `${p.name} ${catName(s, p.cat)} ${p.stone} ${p.finish} ${p.desc} ${p.tags.join(' ')} ${p.cat === 'anklets' ? 'payal' : ''} ${p.cat === 'toe-rings' ? 'bichiya bichhiya' : ''} ${p.cat === 'mens' ? 'men gents' : ''}`.toLowerCase(); return words.every(w => t.includes(w)); });
}
export function header(c) {
  const n = c.bag.reduce((a, b) => a + b.qty, 0), r = c.route, on = (x, y = r === x) => y ? ' aria-current="page"' : '', bagIcon = `${icon.bag}${n ? `<i>${n}</i>` : ''}`, bagName = `aria-label="Bag, ${pcs(n)}"`;
  return `${c.demo ? `<div class="bar"><span>Preview only</span><span role="group" aria-label="Colours">Colours ${THEMES.filter(x => x[4]).map(([k, n, a, b]) => `<button data-do="look" data-k="${k}" aria-label="${n}" title="${n}" aria-pressed="${(c.s.theme || 'light') === k}" style="background:linear-gradient(135deg,${a} 50%,${b} 50%)"></button>`).join('')}</span></div>` : ''}
<header class="top"><a class="skip" href="#main" data-do="skip">Skip to the page</a><a class="logo" href="${c.href('home')}"><img src="${c.root}img/logo.png" alt="" width="240" height="236">Ajay 925</a>
<nav class="links" aria-label="Shop"><a href="${c.href('all')}"${on('all')}>Shop all</a><a href="${c.href('gifts')}"${on('gifts')}>Gifts</a>${catOf(c.s, 'mens') ? `<a href="${c.href('c-mens')}"${on('c-mens')}>${esc(short(c.s, 'mens'))}</a>` : ''}<a href="${c.href('track')}"${on('track')}>Track order</a></nav>
<nav class="me" aria-label="Your things"><a href="${c.href('search')}" aria-label="Search">${icon.search}</a><a class="wide-only" href="${c.href('saved')}" aria-label="Saved, ${pcs(c.saved?.length || 0)}">${icon.heart}</a><a href="${c.href('account')}" aria-label="Account and orders">${icon.user}</a><a href="${c.href('bag')}" ${bagName}>${bagIcon}</a></nav></header>
${/^(p-|checkout|manager|bag|done)/.test(r) ? '' : `<nav class="dock" aria-label="Main">${[['home', 'Home', icon.home], ['all', 'Shop', icon.grid], ['gifts', 'Gifts', icon.gift], ['saved', 'Saved', icon.heart], ['bag', 'Bag', bagIcon]].map(([k, t, i]) => `<a href="${c.href(k)}"${on(k, r === k || k === 'all' && /^[cw]-/.test(r))}>${i}<span>${t}</span></a>`).join('')}</nav>`}`;
}
// The big name in the footer is a drawn shape, not text: it always fills the width exactly, whatever font has loaded.
const MARK = `<svg class="mark" viewBox="0 0 1000 186" aria-hidden="true"><linearGradient id="mk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".36" stop-color="#8f919c"/><stop offset=".5" stop-color="#e9eaf0"/><stop offset=".84" stop-color="#777985"/></linearGradient><path fill="url(#mk)" d="M0 147.1 71.2 3H110L181 147.1H145.3L130 114.8H48.2L32.9 147.1ZM59.7 90.6H118.4L89.2 29.1ZM198.2 28.9V3H230.4V28.9ZM179.8 185.4V164.3H187.7Q192.7 164.3 195.6 161.4Q198.6 158.6 198.6 153V43.4H229.8V156.2Q229.8 170.3 221.4 177.9Q212.9 185.4 199.4 185.4ZM280.3 149.9Q260.1 149.9 248.7 141.7Q237.3 133.4 237.3 118.9Q237.3 91.6 278.9 87.4L320.8 82.7Q330.7 81.7 330.7 74.9V74.7Q330.7 68.2 323.3 64.6Q315.8 60.9 302.9 60.9Q276.7 60.9 273.4 73.2H242.3Q245 57.5 260.6 49Q276.2 40.6 303.5 40.6Q361.8 40.6 361.8 79.1V147.1H332.1V125.7Q317 149.9 280.3 149.9ZM291.2 128.7Q302.3 128.7 311.2 124.9Q320 121.1 325.4 114.6Q330.7 108.2 330.7 100.3V97.1Q325.3 98.9 314.8 100.3L283.3 104.3Q269.4 105.9 269.4 115.6Q269.4 128.7 291.2 128.7ZM372.7 185.4V164.5H393.7Q399.7 164.5 403.8 162.2Q407.8 160 411.2 154L416.1 145.5L358.4 43.4H393.9L432.8 116.6L469.8 43.4H501.6L439.5 159Q432 172.9 421.9 179.2Q411.8 185.4 396.3 185.4ZM602.9 150.1Q578.3 150.1 563.3 145Q548.4 139.8 541.1 131.2Q533.9 122.5 532.5 111.6H566.2Q568.4 118.4 577.2 122.2Q585.9 125.9 602.9 125.9Q626.5 125.9 638.1 114.6Q649.7 103.3 650.5 77.9L650.7 77.1Q643.8 87 629.2 92.4Q614.6 97.9 594.8 97.9Q561.7 97.9 545.3 84.8Q528.8 71.6 528.8 50.4Q528.8 35.7 536.6 24.3Q544.4 12.9 561.3 6.5Q578.3 0 605.5 0Q632.9 0 650.2 7.9Q667.5 15.7 675.4 32.1Q683.4 48.4 683.4 74.3Q683.4 110.4 662.7 130.3Q642 150.1 602.9 150.1ZM605.1 74.3Q627.7 74.3 637.8 67.3Q647.9 60.3 647.9 49.8Q647.9 39.1 637.8 32.1Q627.7 25 605.3 25Q582.7 25 572.7 32.1Q562.7 39.1 562.7 49.8Q562.7 60.3 572.6 67.3Q582.5 74.3 605.1 74.3ZM692.9 147.1V138Q692.9 126.1 698.3 116.5Q703.8 106.9 715.8 98.6Q727.8 90.2 747.4 81.7L775 69.6Q791.8 62.4 798.4 56.6Q805.1 50.9 805.1 43.8Q805.1 34.9 795.5 30Q785.9 25 768.8 25Q731.6 25 727.8 46H694.3Q696.5 23.8 715.9 11.9Q735.3 0 769.6 0Q802.2 0 820.7 11.5Q839.2 23 839.2 43.4Q839.2 58.3 828.7 69.5Q818.2 80.7 794.2 91.4L773 100.7Q758.9 106.9 750.7 112Q742.5 117 737.5 122.3H839.2V147.1ZM924.5 150.1Q898.1 150.1 881.8 143.9Q865.4 137.6 857.5 127.6Q849.7 117.6 848.7 105.9H882.2Q884.6 113.8 894 119.5Q903.3 125.1 924.1 125.1Q944.5 125.1 955.3 118Q966.1 111 966.1 98.5Q966.1 86.2 955.7 79.3Q945.3 72.4 924.5 72.4Q910 72.4 899.4 75.9Q888.8 79.3 883.2 85.8H850.1L862.2 3H990.3V27.8H889.8L884.2 66Q891.8 58.1 904.5 54.7Q917.1 51.3 932.4 51.3Q952.6 51.3 967.8 56.8Q983 62.4 991.5 73Q1000 83.7 1000 98.9Q1000 113.8 992 125.4Q984.1 137 967.3 143.6Q950.6 150.1 924.5 150.1Z"/></svg>`;
export function footer(c) {
  const s = c.s, row = (k, v) => `<div><dt>${k}</dt><dd>${v ? esc(v) : '<em>To be added by the shop</em>'}</dd></div>`;
  return `<footer><div class="wrap foot"><p>Ajay 925 is the sterling silver range of ${esc(s.legalName)}, ${esc(s.address)}.</p>
<nav aria-label="Help"><h2>Help</h2><a href="${c.href('track')}">Track an order</a><a href="${c.href('info-returns')}">Returns</a><a href="${c.href('info-delivery')}">Delivery and payment</a><a href="${c.href('info-care')}">Silver care</a></nav>
<nav aria-label="Policies"><h2>Policies</h2><a href="${c.href('info-privacy')}">Privacy</a><a href="${c.href('info-terms')}">Terms of sale</a><a href="${c.href('info-contact')}">Contact and complaints</a>${c.demo ? `<a href="${c.href('manager')}">Shop manager</a>` : ''}</nav>
<dl><h2>Shop details</h2>${row('Phone', s.phone)}${row('Email', s.email)}${row('GSTIN', s.gstin)}${row('Grievance officer', s.officer)}</dl></div>${MARK}</footer>`;
}
const chips = c => `<nav class="chips cats scroll" aria-label="Categories"><a href="${c.href('all')}"${c.route === 'all' ? ' aria-current="page"' : ''}>All</a>${cats(c.s).map(x => `<a href="${c.href('c-' + x.id)}" ${paintOf(x.hue)}${c.route === 'c-' + x.id ? ' aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</nav>`;
export const tile = (c, x, shape, href) => `<a class="${shape}${isPhoto(x.img) ? ' photo' : ''}"${href ? ` href="${href}"` : ''} ${paintOf(x.hue)}><img src="${esc(src(c, x.img))}" alt="" width="900" height="900" loading="lazy"><span>${esc(x.name)}</span></a>`;
export const views = {
  home(c) {
    const l = live(c), s = c.s, P = p => price(p), gifts = l.filter(p => p.tags.includes(s.seasonTag)).slice(0, 10), fresh = l.filter(p => p.tags.includes('new') && !gifts.includes(p)).slice(0, 8), turn = l.find(p => p.spin), top = Math.max(1000, Math.ceil(Math.max(0, ...l.map(P)) / 500) * 500), max = Math.min(+c.ui.budget || 2000, top), fit = l.filter(p => P(p) <= max && p.stock > 0).sort((a, b) => P(b) - P(a));
    const facts = ['925 sterling silver', 'Every price includes GST', `Free delivery from ${inr(s.freeAbove)}`, `Cash on delivery up to ${inr(s.codLimit)}`, 'Broken or wrong piece? We replace or refund it'], run = facts.map(x => `<span>${x}</span>`).join('');
    const dot = (id, x, y, k) => catOf(s, id) ? `<a class="dot ${k}" href="${c.href('c-' + id)}" style="left:${x}%;top:${y}%">${esc(short(s, id))}</a>` : '', all = cats(s), shape = tiles(all.length);
    return `<section class="hero"><div class="nine"><img src="${c.root}img/chrome-925.webp" alt="925 in polished silver" width="1600" height="631" fetchpriority="high"></div>
<div class="her"><div><img src="${c.root}img/look-party.webp" alt="Smiling woman in a black dress wearing silver earrings, necklace, ring and bracelet" width="867" height="1509" fetchpriority="high">${dot('earrings', 32, 36, 'l')}${dot('necklaces', 55, 61.5, 'b')}${dot('rings', 72, 48, 'r')}</div></div>
<div class="say"><h1>Silver, worn your way</h1><p>Earrings, payal, mangalsutra and more from Ajay Jewellers, Ranchi. Delivered across India.</p><p class="cta"><a class="btn" href="${c.href('all')}">Shop all silver</a><a class="btn ghost" href="${c.href('gifts')}">${esc(s.seasonTitle)}</a></p></div></section>
<div class="ticker"><div>${run}</div><div aria-hidden="true">${run}</div></div>
${all.length ? `<section><h2 class="h">Pick your piece</h2><div class="cover${all.length % 2 ? '' : ' even'}">${all.map((x, i) => tile(c, x, shape[i], c.href('c-' + x.id))).join('')}</div></section>` : ''}
<section><h2 class="h">What are you wearing it for?</h2><div class="looks scroll">${WEAR.map(([k, nm, h, im]) => `<a${/office|festive/.test(im) ? ' class="fill"' : ''} href="${c.href('w-' + k)}" ${paintOf(h)}><b>${nm}</b><img src="${c.root}img/look-${im}.webp" alt="" width="867" height="1509" loading="lazy"><span class="pill">${pcs(l.filter(p => p.tags.includes(k)).length)}</span></a>`).join('')}</div></section>
${l.length ? `<section class="budget"><div class="wrap"><h2><label for="budget">How much would you like to spend?</label></h2><p class="sum-up" aria-live="polite">Up to ${inr(max)}</p><input type="range" id="budget" min="400" max="${top}" step="100" value="${max}" style="--at:${((max - 400) / (top - 400) * 100).toFixed(1)}%"><p>${fit.length ? `${pcs(fit.length)}, highest price first` : 'Nothing at this price yet. Slide to the right.'}</p></div>${rail(c, fit.slice(0, 14))}</section>` : ''}
${turn ? `<section class="spin" ${paintOf('c2')}><div class="turner" data-live data-sheet="${esc(src(c, turn.spin))}" role="img" aria-label="${esc(turn.name)}, turning"></div><div class="txt"><h2>Drag to turn it</h2><p>${esc(turn.name)}. ${esc(turn.desc)}</p><p class="price">${inr(P(turn))}</p><label class="vh" for="turn">Turn the ring</label><input type="range" id="turn" min="0" max="35" step="1"><p><a class="btn on" href="${c.href('p-' + turn.slug)}">See this piece</a></p></div></section>` : ''}
${gifts.length ? `<section><div class="h"><h2>${esc(s.seasonTitle)}</h2><a href="${c.href('gifts')}">See all</a></div>${rail(c, gifts)}</section>` : ''}
${fresh.length ? `<section><div class="h"><h2>New in</h2><a href="${c.href('all')}">See all</a></div>${grid(c, fresh)}</section>` : ''}`;
  },
  list(c) {
    const u = c.ui, r = c.route, w = WEAR.find(x => 'w-' + x[0] === r), base = live(c).filter(p => r === 'all' ? true : r === 'gifts' ? p.tags.includes(c.s.seasonTag) : w ? p.tags.includes(w[0]) : p.cat === r.slice(2)), P = p => price(p);
    let l = base; const b = BANDS[u.band]; if (b) l = l.filter(p => P(p) >= b[1] && P(p) <= b[2]);
    if (u.stone) l = l.filter(p => u.stone === 'plain' ? p.stone === 'No stone' : p.stone !== 'No stone');
    if (u.sort === 'low') l = [...l].sort((x, y) => P(x) - P(y)); if (u.sort === 'high') l = [...l].sort((x, y) => P(y) - P(x)); if (!u.sort) l = [...l].sort((x, y) => (y.stock > 0) - (x.stock > 0));
    const title = r === 'all' ? 'All silver' : r === 'gifts' ? esc(c.s.seasonTitle) : w ? w[1] : esc(catName(c.s, r.slice(2))), hue = r === 'all' ? 'c1' : r === 'gifts' ? 'c2' : w ? w[2] : hueOf(c.s, r.slice(2)), opt = (v, t, cur) => `<option value="${v}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${t}</option>`;
    return `<section class="band${w ? ' worn' : ''}" ${paintOf(hue)}><h1>${title}</h1><p role="status">${pcs(l.length)}</p>${w ? `<img src="${c.root}img/look-${w[3]}.webp" alt="" width="867" height="1509">` : ''}</section>${chips(c)}
<div class="tools"><label>Price<select id="f-band">${opt('', 'Any price', u.band)}${BANDS.map((x, i) => opt(i, x[0], u.band)).join('')}</select></label><label>Stones<select id="f-stone">${opt('', 'Any', u.stone)}${opt('set', 'With stones', u.stone)}${opt('plain', 'Plain silver', u.stone)}</select></label><label>Sort<select id="f-sort">${opt('', 'Featured', u.sort)}${opt('low', 'Low to high', u.sort)}${opt('high', 'High to low', u.sort)}</select></label></div>
${l.length ? grid(c, l) : base.length ? `<div class="none"><p>Nothing at that price. Try another filter.</p><button class="btn" data-do="clear">Clear filters</button></div>` : '<div class="none"><p>New pieces are coming soon.</p></div>'}`;
  },
  search(c) {
    const q = c.ui.q || '', l = q.trim() ? find(live(c), q, c.s) : [];
    return `<section class="wrap seek"><h1 class="vh">Search</h1><form id="find" role="search"><label class="vh" for="q">Search silver jewellery</label><input id="q" type="search" placeholder="Search silver" value="${esc(q)}" autocomplete="off" enterkeyhint="search"></form>
<div class="chips">${['Payal', 'Jhumka', 'Mangalsutra', 'Heart', 'Infinity', 'Gift', 'Men'].map(x => `<button data-do="word" data-w="${x}">${x}</button>`).join('')}</div><p role="status">${q.trim() ? l.length ? pcs(l.length) : `No match for “${esc(q)}”. Try payal, heart or ring.` : ''}</p></section>${l.length ? grid(c, l) : ''}`;
  },
  saved(c) {
    const l = (c.saved || []).map(k => live(c).find(p => p.slug === k)).filter(Boolean);
    return l.length ? `<section class="band" ${paintOf('c2')}><h1>Saved</h1><p role="status">${pcs(l.length)}</p></section>${grid(c, l)}` : `<section class="wrap none"><h1>Nothing saved yet</h1><p>Tap the heart on a piece to keep it here.</p><a class="btn" href="${c.href('all')}">Shop all silver</a></section>`;
  },
  product(c) {
    const p = live(c).find(x => x.slug === c.route.slice(2)); if (!p) return views.missing(c);
    const opts = sizes(p), more = live(c).filter(x => x.cat === p.cat && x !== p).slice(0, 4), row = (k, t) => t ? `<div><dt>${k}</dt><dd>${esc(t)}</dd></div>` : '';
    return `<article class="pdp" ${paintOf(hueOf(c.s, p.cat))}><div class="shot"><img src="${esc(src(c, p.img))}" alt="${esc(p.name)} in 925 silver" width="900" height="900">${heart(c, p)}</div>
<div class="buy"><p class="crumb"><a href="${c.href('c-' + p.cat)}">${esc(catName(c.s, p.cat))}</a></p><h1>${esc(p.name)}</h1><p class="price">${inr(price(p))}</p><p class="sub">Includes GST</p>
<p>${esc(p.desc)}</p>${beads(c, p, 'size', c.ui.size)}
${p.stock > 0 ? `<div class="act"><button class="btn" data-do="add" data-slug="${p.slug}">Add to bag</button><button class="btn ghost" data-do="buy" data-slug="${p.slug}">Buy now</button></div>${p.stock < 3 ? `<p class="low">Only ${p.stock} left</p>` : ''}` : '<p class="low">Sold out for now</p>'}
<form id="pinform" class="pin"><label for="pin">Check delivery to your PIN code</label><div><input id="pin" inputmode="numeric" maxlength="6" placeholder="834001" value="${esc(c.ui.pin || '')}"><button class="btn ghost">Check</button></div><p role="status" id="pinmsg">${esc(c.ui.pinmsg || '')}</p></form>
<dl class="facts">${row('Silver', '925 sterling (92.5% pure)')}${row('Net weight', p.weight ? p.weight + ' g, approximate' : '')}${row('Stone', p.stone)}${row('Finish', p.finish)}${row(sizeName(p.size), opts.length ? '' : p.size)}${row('Made in', c.s.origin)}${row('Item code', p.sku)}</dl>
<p class="note">Arrived broken, faulty or wrong? Tell us within 48 hours and we will replace or refund it. <a href="${c.href('info-returns')}">Returns policy</a></p></div></article>
${more.length ? `<section><h2 class="h">More ${esc(catName(c.s, p.cat).toLowerCase())}</h2>${grid(c, more)}</section>` : ''}`;
  },
  bag(c) {
    const q = quote(c.bag, c.products, c.s);
    if (!q.lines.length) return `<section class="wrap none"><h1>Your bag is empty</h1><p>Pieces you add will wait here.</p><a class="btn" href="${c.href('all')}">Shop all silver</a></section>`;
    return `<section class="wrap two"><div><h1>Your bag</h1>${c.s.shipFee ? `<p class="toward">${q.ship ? `Add ${inr(c.s.freeAbove - q.sub)} more for free delivery` : 'You get free delivery'}<progress max="${c.s.freeAbove}" value="${Math.min(q.sub, c.s.freeAbove)}"></progress></p>` : ''}${q.lines.map(l => `<div class="line"><a href="${c.href('p-' + l.slug)}"><img src="${esc(src(c, l.img))}" alt="" width="900" height="900"></a><div><a href="${c.href('p-' + l.slug)}">${esc(l.name)}</a><small>${esc(l.size)}</small><div class="qty"><button data-do="less" data-slug="${l.slug}" data-size="${esc(l.size)}" aria-label="One less ${esc(l.name)}">−</button><b>${l.qty}</b><button data-do="more" data-slug="${l.slug}" data-size="${esc(l.size)}" aria-label="One more ${esc(l.name)}">+</button><button class="lnk" data-do="drop" data-slug="${l.slug}" data-size="${esc(l.size)}">Remove</button></div></div><b>${inr(l.unit * l.qty)}</b></div>`).join('')}</div>${sums(c, q, `<a class="btn" ${q.errors.length ? 'aria-disabled="true"' : `href="${c.href('checkout')}"`}>Go to checkout</a>`)}</section>`;
  },
  checkout(c) {
    const q = quote(c.bag, c.products, c.s), u = c.ui, f = u.f || {}, e = u.e || {}; if (!q.lines.length) return views.bag(c);
    const inp = (k, t, x = '') => `<label class="fld ${/line|name/.test(k) ? 'wide' : ''}" for="a-${k}">${t}<input id="a-${k}" data-f="${k}" value="${esc(f[k])}" ${x}${e[k] ? ` aria-invalid="true" aria-describedby="e-${k}"` : ''}>${e[k] ? `<small class="err" id="e-${k}">${e[k]}</small>` : ''}</label>`;
    return `<section class="wrap two"><div><h1>Checkout</h1>${signin(c, 'Your phone number', c.s.texts ? 'We send a code to check it, and a message when your order is on the way.' : 'We send a 6-digit code by SMS to check it.')}
<fieldset${c.me ? '' : ' disabled'}><legend>Delivery address</legend><div class="flds">${inp('name', 'Full name', 'autocomplete="name"')}${inp('line1', 'House number and street', 'autocomplete="address-line1"')}${inp('line2', 'Area or landmark (optional)', 'autocomplete="address-line2"')}${inp('pin', 'PIN code', 'inputmode="numeric" maxlength="6" autocomplete="postal-code"')}${inp('city', 'City or town', 'autocomplete="address-level2"')}
<label class="fld" for="a-state">State<select id="a-state" data-f="state" autocomplete="address-level1"${e.state ? ' aria-invalid="true"' : ''}><option value="">Choose</option>${STATES.map(x => `<option${f.state === x ? ' selected' : ''}>${x}</option>`).join('')}</select>${e.state ? `<small class="err">${e.state}</small>` : ''}</label>${inp('email', 'Email (optional)', 'type="email" autocomplete="email"')}</div></fieldset>
<fieldset${c.me ? '' : ' disabled'}><legend>Payment</legend><label class="opt"><input type="radio" name="pay" id="pay-online" value="online"${u.pay !== 'cod' && c.s.online ? ' checked' : ''}${c.s.online ? '' : ' disabled'}><span><b>UPI, card or netbanking</b>${c.s.online ? 'Paid securely through Razorpay.' : 'Opening soon.'}</span></label><label class="opt"><input type="radio" name="pay" id="pay-cod" value="cod"${(u.pay === 'cod' || !c.s.online) && q.cod ? ' checked' : ''}${q.cod ? '' : ' disabled'}><span><b>Cash on delivery</b>${q.cod ? 'Pay the courier when it arrives.' : `Only for orders up to ${inr(c.s.codLimit)}.`}</span></label></fieldset></div>
${sums(c, q, `<button class="btn" data-do="place"${c.me && !u.busy && !q.errors.length ? '' : ' disabled'}>${u.busy ? 'Please wait' : u.pay === 'cod' || !c.s.online ? 'Place order' : `Pay ${inr(q.total)}`}</button><small>${c.me ? 'By ordering you accept our ' : 'Verify your phone number to continue. By ordering you accept our '}<a href="${c.href('info-terms')}">terms of sale</a> and <a href="${c.href('info-returns')}">returns policy</a>.</small>`)}</section>`;
  },
  done(c) {
    const o = c.ui.order; if (!o) return views.track(c);
    return `<section class="wrap done"><h1>${o.status === 'pending' ? 'Payment not finished' : 'Thank you, your order is placed'}</h1><p>${o.status === 'pending' ? `We are holding your pieces for ${c.s.holdMin} minutes. Pay now to keep them.` : `Order <b>${esc(o.no)}</b>. ${c.s.texts ? `We will message ${esc(o.phone)} when it is on the way.` : 'You can follow it under Your orders.'}`}</p>${o.status === 'pending' ? `<p><button class="btn" data-do="repay" data-no="${esc(o.no)}">Pay ${inr(o.total)}</button></p>` : ''}${order(c, o)}<p><a class="btn ghost" href="${c.href('all')}">Keep shopping</a></p></section>`;
  },
  account(c) {
    if (!c.me) return `<section class="wrap slim"><h1>Sign in</h1>${signin(c, 'Your phone number', 'We send a 6-digit code by SMS. No password needed.')}</section>`;
    const l = c.ui.orders || [];
    return `<section class="wrap slim"><h1>Your orders</h1><p>Signed in as ${esc(c.me)}. <button class="lnk" data-do="logout">Sign out</button></p>${l.length ? l.map(o => order(c, o)).join('') : `<p>No orders yet.</p><p><a class="btn" href="${c.href('all')}">Shop all silver</a></p>`}</section>`;
  },
  track(c) {
    return `<section class="wrap slim"><h1>Track an order</h1><form id="trackform" class="flds"><label class="fld" for="t-no">Order number<input id="t-no" placeholder="AJ-1001" value="${esc(c.ui.tno || '')}"></label><label class="fld" for="t-ph">Phone number used<input id="t-ph" inputmode="tel" value="${esc(c.ui.tph || '')}"></label><button class="btn">Track</button></form><p role="status" class="err">${esc(c.ui.terr || '')}</p>${c.ui.tracked ? order(c, c.ui.tracked) : ''}</section>`;
  },
  info(c) {
    const s = c.s, k = c.route.slice(5), add = v => v ? esc(v) : '<em>to be added by the shop</em>', T = {
      returns: ['Returns', `<p>We accept a return when the piece arrives <b>broken, faulty, wrong or not as described</b>. Tell us within <b>48 hours</b> of delivery, with photos of the piece and the packet.</p><p>We then replace it, or refund the full amount including delivery. We arrange the pickup and pay for it.</p><p>We do not take back pieces because of a change of mind, so please check the size and weight before ordering.</p>`],
      delivery: ['Delivery and payment', `<p>We deliver to homes across India by courier. Delivery is ${s.shipFee ? `${inr(s.shipFee)} on orders under ${inr(s.freeAbove)} and free above that` : 'free'}.</p><p><b>Pay online</b> by UPI, card or netbanking through Razorpay. If a payment is not finished, we hold your pieces for ${s.holdMin} minutes and then release them.</p><p><b>Pay cash on delivery</b> on orders up to ${inr(s.codLimit)}, where the courier offers it.</p>`],
      care: ['Silver care', '<p>Silver darkens slowly when it meets air, sweat and perfume. That is normal and it cleans off.</p><ul><li>Put jewellery on last, after perfume and cream.</li><li>Take it off before bathing, swimming or washing up.</li><li>Wipe with a soft dry cloth and keep it in a closed pouch.</li><li>Do not use silver dip on oxidised pieces, stones or pearl beads.</li></ul>'],
      privacy: ['Privacy', `<p>We keep your phone number, address and orders so that we can deliver what you bought and handle returns. We share your address and phone number with the courier, and payment details go directly to Razorpay. We never see or store your card or UPI PIN.</p><p>We do not sell your details. To see or delete what we hold, write to ${add(s.email)}. Order bills are kept for as long as tax law requires.</p>`],
      terms: ['Terms of sale', `<p>The seller is ${esc(s.legalName)}, ${esc(s.address)}. GSTIN: ${add(s.gstin)}.</p><p>Prices are in rupees and include GST. The price shown when you place the order is the price you pay.</p><p>Weights are approximate and may vary slightly from piece to piece. Photos may look larger than the real piece, so please check the size.</p><p>If we cannot supply a piece you paid for, we refund you in full.</p>`],
      contact: ['Contact and complaints', `<dl class="facts"><div><dt>Seller</dt><dd>${esc(s.legalName)}</dd></div><div><dt>Shop</dt><dd>${add(s.address)}</dd></div><div><dt>Phone</dt><dd>${add(s.phone)}</dd></div><div><dt>WhatsApp</dt><dd>${add(s.whatsapp)}</dd></div><div><dt>Email</dt><dd>${add(s.email)}</dd></div><div><dt>Grievance officer</dt><dd>${add(s.officer)}</dd></div></dl><p>We reply to every complaint within 48 hours and settle it within one month.</p>`],
    }[k]; return T ? `<section class="wrap slim text"><h1>${T[0]}</h1>${T[1]}</section>` : views.missing(c);
  },
  missing: c => `<section class="wrap none"><h1>We could not find that page</h1><p>The piece may have sold out or moved.</p><a class="btn" href="${c.href('all')}">Shop all silver</a></section>`,
};
const beads = (c, p, name, cur) => { const o = sizes(p); return o.length ? `<fieldset class="sz"><legend>${sizeName(p.size)}</legend>${o.map((x, i) => `<label><input type="radio" name="${name}" value="${esc(x)}" id="${name}-${i}"${cur === x ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</fieldset>${name === 'size' && kindOf(p.size) === 'ring' ? `<details class="guide"><summary>Find your ring size</summary><p>Take a ring that fits you. Measure straight across the inside, in millimetres, and pick the nearest size.</p><ul>${seq(6, 28).map(n => `<li><b>${n}</b> ${across(n)} mm</li>`).join('')}</ul></details>` : ''}` : ''; };
const sheet = c => { const p = c.ui.sheet && live(c).find(x => x.slug === c.ui.sheet); return p ? `<div class="veil" data-do="shutsheet"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a size" ${paintOf(hueOf(c.s, p.cat))}><img src="${esc(src(c, p.img))}" alt="" width="900" height="900"><div><h2>${esc(p.name)}</h2><p class="price">${inr(price(p))}</p>${beads(c, p, 'pick', c.ui.pick)}<button class="btn on" data-do="pickadd" data-slug="${p.slug}"${c.ui.pick ? '' : ' disabled'}>${c.ui.pick ? 'Add to bag' : 'Choose a size'}</button></div><button class="heart" data-do="shutsheet" aria-label="Close">${icon.shut}</button></div>` : ''; };
const sums = (c, q, btn) => `<aside class="sum"><h2>Order total</h2><p><span>${(n => `${n} ${n === 1 ? 'piece' : 'pieces'}`)(q.lines.reduce((a, l) => a + l.qty, 0))}</span><b>${inr(q.sub)}</b></p><p><span>Delivery</span><b>${q.ship ? inr(q.ship) : 'Free'}</b></p><p class="tot"><span>Total, with GST</span><b>${inr(q.total)}</b></p>${q.errors.concat(c.ui.err || []).map(x => `<p class="err" role="alert">${esc(x)}</p>`).join('')}${btn}</aside>`;
const signin = (c, t, d) => { const u = c.ui; return `<fieldset><legend>${t}</legend>${c.me ? `<p class="ok">${esc(c.me)} is verified.</p>` : `<p>${d}</p><form id="otpform" class="otp"><label class="fld" for="ph">10-digit mobile number<input id="ph" inputmode="tel" autocomplete="tel-national" maxlength="14" value="${esc(u.ph || '')}"${u.sent ? ' readonly' : ''}></label>${u.sent ? '<label class="fld" for="otp">Code from the SMS<input id="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label>' : ''}<button class="btn">${u.sent ? 'Verify' : 'Send code'}</button>${u.sent ? '<button type="button" class="lnk" data-do="renum">Change number</button>' : ''}</form><p role="status" class="${u.otperr ? 'err' : 'sub'}">${esc(u.otperr || u.otpmsg || '')}</p>`}</fieldset>`; };
export const order = (c, o) => { const steps = ['placed', 'packed', 'shipped', 'delivered'], at = steps.indexOf(o.status); return `<div class="ord"><p><b>${esc(o.no)}</b><span>${when(o.at)}</span></p>${at >= 0 ? `<ol class="steps">${steps.map((x, i) => `<li${i <= at ? ' class="on"' : ''}>${STATUS[x]}</li>`).join('')}</ol>` : `<p class="low">${STATUS[o.status]}</p>`}${o.awb ? `<p>${o.courier ? esc(o.courier) + ', tracking' : 'Tracking'} number <b>${esc(o.awb)}</b></p>` : ''}<ul>${o.lines.map(l => `<li>${esc(l.name)}${l.size ? ', ' + esc(l.size) : ''} × ${l.qty}<b>${inr(l.unit * l.qty)}</b></li>`).join('')}</ul><p><span>${o.pay === 'cod' ? 'Cash on delivery' : o.status === 'pending' ? 'Not paid yet' : 'Paid online'}</span><b>${inr(o.total)}</b></p>${o.issue ? `<p class="ok">You reported a problem on ${when(o.issue.at)}. ${o.issue.closed ? 'The shop has settled it.' : 'The shop will reply within 48 hours.'}</p>` : c.me && canReport(o) ? `<details class="rep"><summary>Report a broken or wrong piece</summary><form data-form="issue" data-no="${esc(o.no)}"><label class="fld" for="is-${esc(o.no)}">What is wrong?<textarea id="is-${esc(o.no)}" rows="3" maxlength="600"></textarea></label><button class="btn">Send to the shop</button></form></details>` : ''}</div>`; };
export const canReport = (o, now = Date.now()) => o.status === 'delivered' && !o.issue && now - Date.parse(o.deliveredAt || 0) < 48 * 36e5;
export function render(c) {
  const r = c.route, v = r.startsWith('manager') && c.manager ? 'manager' : r === 'home' ? 'home' : r === 'all' || r === 'gifts' || /^[cw]-/.test(r) ? 'list' : r.startsWith('p-') ? 'product' : r.startsWith('info-') ? 'info' : views[r] ? r : 'missing';
  return header(c) + `<main id="main" tabindex="-1">${v === 'manager' ? c.manager(c) : views[v](c)}</main>` + footer(c) + sheet(c);
}
export function meta(c) {
  const r = c.route, p = r.startsWith('p-') && c.products.find(x => x.slug === r.slice(2) && x.live);
  if (p) return { title: `${p.name} in 925 silver | Ajay 925`, desc: `${p.desc} ${p.weight ? p.weight + ' g ' : ''}925 sterling silver, ${inr(price(p))} with GST.`, img: /\.webp$/.test(p.img) ? 'img/share.jpg' : p.img, p };
  const t = r.startsWith('c-') ? catName(c.s, r.slice(2)) : r.startsWith('w-') ? `${WEAR.find(x => x[0] === r.slice(2))?.[1] || ''} jewellery` : { search: 'Search', saved: 'Saved', all: 'All silver', gifts: c.s.seasonTitle, bag: 'Your bag', checkout: 'Checkout', account: 'Your orders', track: 'Track an order' }[r] || (r.startsWith('info-') ? 'Help' : '');
  return { title: t ? `${t} | Ajay 925 sterling silver` : 'Ajay 925 sterling silver jewellery, Ranchi', desc: 'Sterling silver earrings, rings, payal, mangalsutra and men’s silver from Ajay Jewellers, Ranchi. Cash on delivery, UPI and cards.', img: 'img/share.jpg' };
}
