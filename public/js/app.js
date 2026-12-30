// The customer's side of the shop: bag, search, sign-in, checkout. Page HTML comes from core.js.
import { render, meta, quote, sizes, phone10, checkAddress, esc } from './core.js';

// Patch the page in place so photos do not flicker and the keyboard stays open.
export function morph(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return a.replaceWith(b.cloneNode(true));
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  if (a.nodeType !== 1 || a.dataset.live !== undefined) return; // the turning ring looks after itself
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(name);
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') { if (/radio|checkbox/.test(a.type)) a.checked = b.hasAttribute('checked'); else if (a.type !== 'file' && b.hasAttribute('value') && a.value !== b.getAttribute('value') && document.activeElement !== a) a.value = b.getAttribute('value'); return; }
  const x = [...a.childNodes], y = [...b.childNodes];
  y.forEach((n, i) => x[i] ? morph(x[i], n) : a.append(n.cloneNode(true))); x.slice(y.length).forEach(n => n.remove());
  if (a.nodeName === 'SELECT') { const o = [...a.options].findIndex(o => o.hasAttribute('selected')); a.selectedIndex = o < 0 ? 0 : o; }
}
const BAG = 'a925-bag', SAVED = 'a925-saved', load = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const calm = matchMedia('(prefers-reduced-motion:reduce)');

export async function start({ api, href, routeOf, go: move, root = '', demo = false, saved = {} }) {
  let shopGo; const go = r => shopGo(r);
  const app = document.getElementById('app'), toast = document.getElementById('toast');
  const c = { products: [], s: {}, me: '', admin: false, demo, root, href, bag: saved.bag || (demo ? [] : load(BAG)), saved: saved.saved || load(SAVED), ui: saved.ui || {}, route: routeOf(), manager: null };
  let mgr = null, timer, tapped = false, last = '', back = null; const place = {};
  shopGo = r => { tapped = true; move(r); };
  const keep = () => { c.ui.key = ''; try { if (!demo) localStorage.setItem(BAG, JSON.stringify(c.bag)); } catch { } };
  const say = (t, link) => { toast.innerHTML = `<span>${esc(t)}</span>${link ? `<a href="${href('bag')}">See bag</a>` : ''}`; toast.hidden = false; clearTimeout(timer); timer = setTimeout(() => { toast.hidden = true; }, 5000); };
  const paint = fresh => {
    const box = document.createElement('div'); box.innerHTML = render(c); if (fresh === true) app.replaceChildren(...box.childNodes); else morph(app, Object.assign(box, { id: 'app' })); document.title = meta(c).title; document.documentElement.dataset.look = c.s.theme || 'light'; turner();
    app.querySelectorAll('.cats [aria-current]').forEach(e => { const p = e.parentElement; if (e.offsetLeft + e.offsetWidth > p.scrollLeft + p.clientWidth || e.offsetLeft < p.scrollLeft) p.scrollLeft = e.offsetLeft - 60; });
  };
  const reload = async () => { const d = await api('GET', 'shop'); c.products = d.products; c.s = d.settings; c.me = d.me; c.admin = d.admin; c.pw = d.pw; c.bag = c.bag.filter(b => c.products.some(p => p.slug === b.slug)); keep(); };
  const enter = async first => {
    if (last) place[last] = scrollY; c.route = routeOf(); const u = c.ui; u.err = null; u.sheet = ''; u.size = ''; u.pinmsg = ''; u.terr = ''; if (c.route !== 'done') u.order = null; if (c.route !== 'track') u.tracked = null;
    if (c.route.startsWith('manager')) { mgr ||= (await import('./manager.js')).default({ api, c, paint, say, reload }); c.manager = mgr.view; await mgr.enter(); }
    if (c.route === 'account' && c.me) u.orders = (await api('GET', 'orders')).orders;
    if (first) { paint(true); last = c.route; return; }
    const y = tapped ? 0 : place[c.route] || 0; tapped = false; last = c.route; // Back returns to the same spot
    const show = () => { paint(true); scrollTo(0, y); };
    if (document.startViewTransition && !calm.matches) await document.startViewTransition(show).updateCallbackDone.catch(() => { }); else show();
    app.querySelector(c.route === 'search' ? '#q' : '#main')?.focus({ preventScroll: true });
  };
  // the turning ring: 36 pictures on one sheet, moved by scrolling, dragging or the slider
  const turner = () => {
    const el = app.querySelector('.turner'), bar = app.querySelector('#turn'); if (!el || el.dataset.on) return; el.dataset.on = '1'; let f = 0, drag = null, by = 0;
    const set = n => { f = ((n % 36) + 36) % 36; const k = Math.round(f) % 36; el.style.backgroundPosition = `${k % 6 * 20}% ${Math.floor(k / 6) * 20}%`; if (document.activeElement !== bar) bar.value = k; };
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { el.style.backgroundImage = `url("${el.dataset.sheet}")`; o.disconnect(); } }, { rootMargin: '600px' }).observe(el);
    const roll = () => { if (!el.isConnected) return removeEventListener('scroll', roll); if (drag || calm.matches) return; const r = el.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) set(by + (innerHeight - r.top) / (innerHeight + r.height) * 26); };
    addEventListener('scroll', roll, { passive: true }); set(0); roll();
    el.onpointerdown = e => { drag = { x: e.clientX, f }; el.setPointerCapture(e.pointerId); }; el.onpointermove = e => { if (drag) set(drag.f + (e.clientX - drag.x) / 9); }; el.onpointerup = el.onpointercancel = () => { if (drag) { by += f - drag.f; drag = null; } }; bar.oninput = () => set(+bar.value);
  };
  const fail = e => { const u = c.ui; u.busy = false; if (e.fields) u.e = e.fields; u.err = e.message; paint(); app.querySelector('[aria-invalid]')?.focus(); };
  const change = (slug, size, by, size0) => {
    const p = c.products.find(x => x.slug === slug); let b = c.bag.find(x => x.slug === slug && x.size === size);
    if (!b && by > 0) c.bag.push(b = { slug, size, qty: 0 }); if (!b) return false;
    const n = c.bag.filter(x => x.slug === slug).reduce((a, x) => a + x.qty, 0) + by; if (by > 0 && n > Math.min(10, p.stock)) { if (!b.qty) c.bag.pop(); say(p.stock > 10 ? 'You can order up to 10 of one piece.' : `Only ${p.stock} in stock.`); return false; }
    b.qty += by; c.bag = c.bag.filter(x => x.qty > 0); keep(); return true;
  };
  const pay = async (o, rz) => {
    const u = c.ui; u.order = o;
    try { const r = await api.pay(rz, { name: 'Ajay 925', description: `Order ${o.no}`, prefill: { name: u.f?.name, contact: '+91' + o.phone, email: u.f?.email || '' }, theme: { color: '#000000' } }); u.order = (await api('POST', 'pay', { no: o.no, ...r })).order; }
    catch (e) { if (e.message !== 'closed') say(e.message); }
  };
  const finish = o => { c.bag = []; keep(); const u = c.ui; u.busy = false; u.key = ''; if (c.ui.order?.no !== o.no) u.order = o; const keepOrder = u.order; go('done'); u.order = keepOrder; reload().then(paint, () => { }); };
  const does = {
    skip() { app.querySelector('#main').focus(); app.querySelector('#main').scrollIntoView(); },
    add(d, buy) {
      const p = c.products.find(x => x.slug === d.slug), opts = sizes(p);
      if (opts.length && !c.ui.size) { const f = app.querySelector('.sz'); f.classList.add('miss'); f.scrollIntoView({ block: 'center' }); f.querySelector('input').focus({ preventScroll: true }); return say('Choose a size first.'); }
      if (change(p.slug, opts.length ? c.ui.size : p.size || '', 1)) { if (buy === true) return go('checkout'); paint(); say(`${p.name} is in your bag.`, 1); } else if (buy === true && c.bag.some(b => b.slug === p.slug)) go('checkout');
    },
    buy(d) { does.add(d, true); }, more(d) { change(d.slug, d.size, 1); paint(); }, less(d) { change(d.slug, d.size, -1); paint(); },
    drop(d) { c.bag = c.bag.filter(b => !(b.slug === d.slug && b.size === d.size)); keep(); paint(); },
    clear() { Object.assign(c.ui, { band: '', stone: '', sort: '', q: '' }); paint(); },
    renum() { Object.assign(c.ui, { sent: false, otperr: '', otpmsg: '' }); paint(); },
    save(d) { const on = c.saved.includes(d.slug); c.saved = on ? c.saved.filter(x => x !== d.slug) : [d.slug, ...c.saved]; try { localStorage.setItem(SAVED, JSON.stringify(c.saved)); } catch { } paint(); },
    quick(d, b) { const p = c.products.find(x => x.slug === d.slug); if (!sizes(p).length) return does.add(d); back = b; c.ui.pick = ''; c.ui.sheet = d.slug; paint(); app.querySelector('.sheet input')?.focus({ preventScroll: true }); },
    shutsheet() { c.ui.sheet = ''; paint(); back?.isConnected && back.focus({ preventScroll: true }); },
    pickadd(d) { const n = c.products.find(x => x.slug === d.slug).name; if (change(d.slug, c.ui.pick, 1)) { does.shutsheet(); say(`${n} is in your bag.`, 1); } },
    async look(d, b) { await api('POST', 'admin/settings', { theme: d.k }); await reload(); if (document.startViewTransition && !calm.matches) document.startViewTransition(paint); else paint(); say(b.title); },
    word(d) { c.ui.q = d.w; paint(); },
    async logout() { await api('POST', 'logout'); c.me = ''; if (!c.pw) c.admin = false; c.ui.orders = null; paint(); },
    async place() {
      const u = c.ui, a = checkAddress(u.f), q = quote(c.bag, c.products, c.s), how = u.pay === 'cod' || !c.s.online ? 'cod' : 'online'; u.e = a.errors; u.err = null;
      if (!a.ok) return fail({ message: 'Please check the address.', fields: a.errors });
      u.busy = true; u.key ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16)).join(''); paint();
      try { const r = await api('POST', 'order', { items: c.bag, address: a.value, pay: how, key: u.key, expect: q.total }); if (r.rz) await pay(r.order, r.rz); finish(r.order); }
      catch (e) { if (e.error) u.key = ''; /* after a lost connection the same key finds the same order */ if (e.stale) await reload(); if (e.signin) c.me = ''; fail(e); }
    },
    async repay(d) { try { const r = await api('POST', 'repay', { no: d.no }); await pay(r.order, r.rz); } catch (e) { say(e.message); } paint(); },
  };
  const forms = {
    find(f) { f.q.blur(); },
    async otpform(f) {
      const u = c.ui; u.otperr = u.otpmsg = ''; const b = f.querySelector('.btn'); b.disabled = true;
      try {
        if (!u.sent) { const p = phone10(f.ph.value); if (!p) throw Error('Enter a 10-digit mobile number.'); u.ph = p; u.otpmsg = (await api('POST', 'otp', { phone: p })).message; u.sent = true; paint(); document.getElementById('otp')?.focus(); b.disabled = false; return; }
        const r = await api('POST', 'verify', { phone: u.ph, code: f.otp.value.trim() }); c.me = r.me; c.admin = r.admin; u.sent = false; if (c.route !== 'checkout') await enter(true);
      } catch (e) { u.otperr = e.message; } b.disabled = false; paint();
    },
    async pinform(f) { const v = c.ui.pin = f.pin.value.trim(); if (!/^[1-9]\d{5}$/.test(v)) { c.ui.pinmsg = 'Enter a 6-digit PIN code.'; return paint(); } c.ui.pinmsg = 'Checking'; paint(); try { c.ui.pinmsg = (await api('GET', 'pin/' + v)).message; } catch (e) { c.ui.pinmsg = e.message; } paint(); },
    async trackform(f) { const u = c.ui; u.tno = f['t-no'].value; u.tph = f['t-ph'].value; u.terr = ''; u.tracked = null; try { u.tracked = (await api('POST', 'track', { no: u.tno, phone: u.tph })).order; } catch (e) { u.terr = e.message; } paint(); },
    async issue(f) { try { await api('POST', 'issue', { no: f.dataset.no, text: f.querySelector('textarea').value }); c.ui.orders = (await api('GET', 'orders')).orders; say('Sent to the shop. We reply within 48 hours.'); paint(); } catch (e) { say(e.message); } },
  };
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-do]'); if (b) { if (b.tagName === 'A') e.preventDefault(); const f = does[b.dataset.do] || mgr?.does[b.dataset.do]; return f && Promise.resolve(f(b.dataset, b)).catch(x => say(x.message)); }
    const a = e.target.closest('a[href]'); if (!a) return;
    if (a.dataset.band) Object.assign(c.ui, { band: a.dataset.band, q: '', stone: '', sort: '' }); else if (a.closest('.cats,.cover,.looks,.h,.dock,.links')) Object.assign(c.ui, { band: '', stone: '', sort: '' }); tapped = true;
    const pic = a.closest('.card')?.querySelector('img'); if (pic) pic.style.viewTransitionName = 'shot';
    if (!demo && a.origin === location.origin && !e.metaKey && !e.ctrlKey && !e.shiftKey && !a.target && !/^\/(uploads|img)\//.test(a.pathname)) { e.preventDefault(); go(a.pathname.slice(1) || 'home'); }
  });
  app.addEventListener('submit', e => { e.preventDefault(); const k = e.target.dataset.form || e.target.id, f = forms[k] || mgr?.forms[k]; if (f) Promise.resolve(f(e.target)).catch(x => say(x.message)); });
  app.addEventListener('input', e => { const t = e.target; if (t.dataset.f) { (c.ui.f ||= {})[t.dataset.f] = t.value; if (c.ui.e?.[t.dataset.f]) { delete c.ui.e[t.dataset.f]; c.ui.err = null; paint(); } } else if (t.id === 'ph') c.ui.ph = t.value; else if (t.id === 'pin') c.ui.pin = t.value; else if (t.id === 'q') { c.ui.q = t.value; paint(); } else if (t.id === 'budget') { c.ui.budget = +t.value; paint(); app.querySelector('.budget .rail')?.scrollTo(0, 0); } else mgr?.input(t); });
  app.addEventListener('change', e => { const t = e.target, u = c.ui; if (t.id.startsWith('f-')) { u[t.id.slice(2)] = t.value; paint(); } else if (t.name === 'size') { u.size = t.value; paint(); } else if (t.name === 'pick') { u.pick = t.value; paint(); } else if (t.name === 'pay') { u.pay = t.value; paint(); } else mgr?.change(t); });
  addEventListener('keydown', e => { if (!c.ui.sheet) return; if (e.key === 'Escape') does.shutsheet(); if (e.key === 'Tab') { const f = [...app.querySelectorAll('.sheet button:not(:disabled),.sheet input')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f.at(e.shiftKey ? -1 : 0).focus(); } } });
  toast.addEventListener('click', e => { const a = e.target.closest('a'); if (a && !demo) { e.preventDefault(); go('bag'); } toast.hidden = true; });
  try { history.scrollRestoration = 'manual'; } catch { }
  await reload(); await enter(true);
  return { enter, c, snapshot: () => { const { otperr, otpmsg, sent, busy, ...ui } = c.ui; return { bag: c.bag, saved: c.saved, ui }; } };
}
