// The owner's side: orders, pieces with price and stock, shop details.
import { CATS, STATUS, WEAR, THEMES, inr, esc, catName } from './core.js';
const time = iso => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), day = iso => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
const TABS = [['manager', 'Orders'], ['manager-pieces', 'Pieces and stock'], ['manager-shop', 'Shop details']];
const SHOW = [['todo', 'To send', o => ['placed', 'packed'].includes(o.status)], ['shipped', 'On the way', o => o.status === 'shipped'], ['check', 'Needs you', o => o.status === 'refund' || o.issue && !o.issue.closed || o.extraPay?.length], ['pending', 'Not paid yet', o => o.status === 'pending'], ['all', 'All', () => true]];
const btn = (act, o, t, ghost) => `<button class="btn${ghost ? ' ghost' : ''}" data-do="act" data-act="${act}" data-no="${esc(o.no)}">${t}</button>`;
const blank = { slug: '', name: '', cat: 'rings', price: '', weight: '', stone: '', finish: 'Rhodium', size: '', desc: '', stock: 1, live: true, img: '', tags: [] };

export default ({ api, c, paint, say, reload }) => {
  const m = { orders: [], products: [], s: {}, set: {}, show: 'todo', edit: null, q: '', ship: false };
  const pull = async () => { const d = await api('GET', 'admin/all'); Object.assign(m, { orders: d.orders, products: d.products, s: d.settings, ship: d.courier, set: { ...d.settings } }); };
  const src = p => !p ? '' : /^data:/.test(p) ? p : c.root + p;

  const job = o => {
    const a = o.address, gst = o.sub - o.sub / (1 + o.gst / 100), s = o.status, hold = s === 'pending';
    return `<article class="job"><div><p><b>${esc(o.no)}</b><br>${time(o.at)}</p><p><b>${STATUS[s]}</b></p><p>${o.pay === 'cod' ? `Collect ${inr(o.total)} in cash` : o.paidId ? `Paid ${inr(o.total)} online` : 'Not paid yet'}<br><small>Pieces include ${o.gst}% GST of ${inr(gst)}</small></p></div>
<div><ul>${o.lines.map(l => `<li><b>${l.qty} × ${esc(l.name)}</b><br><small>${esc(l.sku)}${l.size ? ', ' + esc(l.size) : ''}${l.weight ? `, ${l.weight} g` : ''}</small></li>`).join('')}</ul></div>
<div><p><b>${esc(a.name)}</b><br>${esc([a.line1, a.line2, a.city].filter(Boolean).join(', '))}<br>${esc(a.state)} ${esc(a.pin)}<br><a href="tel:+91${esc(o.phone)}">${esc(o.phone)}</a></p>${o.awb ? `<p>${esc(o.courier || 'Courier')}: <b>${esc(o.awb)}</b></p>` : ''}${o.issue && !o.issue.closed ? `<p class="warn">Reported ${time(o.issue.at)}: ${esc(o.issue.text)}</p>` : ''}${o.extraPay?.length ? `<p class="warn">Paid twice. Refund ${esc(o.extraPay.join(', '))} in Razorpay.</p>` : ''}${s === 'refund' ? `<p class="warn">${o.paidId ? `Refund ${inr(o.total)} in Razorpay, payment ${esc(o.paidId)}.` : `Refund ${inr(o.total)} to the customer.`}</p>` : ''}
<div class="do">${s === 'placed' ? btn('packed', o, 'Mark packed') : ''}${['placed', 'packed'].includes(s) ? `${m.ship ? `<button class="btn" data-do="book" data-no="${esc(o.no)}">${o.shipmentId ? 'Try courier again' : 'Book Shiprocket courier'}</button>` : ''}<label class="fld" for="awb-${esc(o.no)}">Tracking number<input id="awb-${esc(o.no)}" data-awb="${esc(o.no)}"></label>${btn('shipped', o, 'Mark sent', 1)}` : ''}${s === 'shipped' ? btn('delivered', o, 'Mark delivered') + btn('back', o, 'Came back', 1) : ''}${s === 'delivered' && o.issue && !o.issue.closed ? btn('settled', o, 'Replaced or settled') + btn('refund', o, 'Refund it', 1) : ''}${s === 'refund' ? btn('refunded', o, 'I have refunded it') : ''}${['placed', 'packed'].includes(s) || hold ? btn('cancel', o, m.ask === o.no ? 'Yes, cancel it' : 'Cancel order', 1) : ''}</div></div></article>`;
  };
  const orders = () => { const f = SHOW.find(x => x[0] === m.show), l = m.orders.filter(f[2]); return `<div class="chips scroll">${SHOW.map(([k, t, fn]) => `<button data-do="show" data-k="${k}" aria-pressed="${k === m.show}">${t} ${m.orders.filter(fn).length}</button>`).join('')}</div>${l.length ? l.map(job).join('') : `<p>${m.orders.length ? 'Nothing here right now.' : 'No orders yet. New orders appear here.'}</p>`}`; };
  const inp = (o, k, t, x = '') => `<label class="fld${/name|desc|address/.test(k) ? ' wide' : ''}" for="e-${k}">${t}${k === 'desc' ? `<textarea id="e-desc" data-e="desc" rows="2" maxlength="400">${esc(o[k])}</textarea>` : `<input id="e-${k}" data-e="${k}" value="${esc(o[k] || (k === 'stock' ? o[k] : ''))}" ${x}>`}</label>`;
  const editor = () => { const e = m.edit; if (!e) return ''; return `<form class="edit" data-form="piece"><div><img src="${esc(src(e.img) || c.root + 'img/icon.png')}" alt="${e.img ? 'Photo of this piece' : 'No photo yet'}" width="900" height="900"><label class="fld" for="e-photo">${e.img ? 'Change photo' : 'Add photo'}<input id="e-photo" type="file" accept="image/*"></label></div>
<div class="flds"><h2 class="wide">${e.slug ? 'Edit piece' : 'Add a piece'}</h2>${inp(e, 'name', 'Name')}<label class="fld" for="e-cat">Category<select id="e-cat" data-e="cat">${CATS.map(([k, t]) => `<option value="${k}"${k === e.cat ? ' selected' : ''}>${t}</option>`).join('')}</select></label>${inp(e, 'price', 'Price with GST, ₹', 'inputmode="numeric"')}${inp(e, 'stock', 'Stock', 'inputmode="numeric"')}${inp(e, 'weight', 'Weight in grams (optional)', 'inputmode="decimal"')}${inp(e, 'size', 'Size', 'placeholder="US 6, US 7, US 8"')}${inp(e, 'stone', 'Stone')}${inp(e, 'finish', 'Finish')}${inp(e, 'desc', 'Description')}
<div class="row"><label class="chk"><input type="checkbox" id="e-live" data-e="live"${e.live ? ' checked' : ''}>Show on the shop</label><label class="chk"><input type="checkbox" id="e-new" data-tag="new"${e.tags.includes('new') ? ' checked' : ''}>New in</label><label class="chk"><input type="checkbox" id="e-gift" data-tag="gift"${e.tags.includes('gift') ? ' checked' : ''}>Gift</label></div><div class="row"><span>Good for</span>${WEAR.map(([k, t]) => `<label class="chk"><input type="checkbox" id="e-${k}" data-tag="${k}"${e.tags.includes(k) ? ' checked' : ''}>${t}</label>`).join('')}</div>
<div class="row"><button class="btn">Save piece</button><button type="button" class="lnk" data-do="shut">Close</button></div></div></form>`; };
  const pieces = () => { const l = m.products.filter(p => (p.name + ' ' + p.sku + ' ' + p.cat).toLowerCase().includes(m.q.toLowerCase())); return `${editor()}<div class="tools"><p>${m.products.length} pieces, ${m.products.filter(p => p.stock < 1).length} sold out</p><label class="fld" for="m-find">Find a piece<input id="m-find" value="${esc(m.q)}"></label><button class="btn" data-do="edit" data-slug="">Add a piece</button></div>${l.map(p => `<div class="stockrow${p.live ? '' : ' off'}"><img src="${esc(src(p.img))}" alt="" width="900" height="900" loading="lazy"><div><b>${esc(p.name)}</b><small>${esc(p.sku)}, ${catName(p.cat)}${p.live ? '' : ', hidden'}</small></div><label class="fld" for="pr-${p.slug}">Price, ₹<input id="pr-${p.slug}" data-price="${p.slug}" inputmode="numeric" value="${p.price}"></label><label class="fld" for="st-${p.slug}">Stock<input id="st-${p.slug}" data-stock="${p.slug}" inputmode="numeric" value="${p.stock}"></label><button class="lnk" data-do="edit" data-slug="${p.slug}" aria-label="Edit ${esc(p.name)}">Edit</button></div>`).join('')}`; };
  const F = [['legalName', 'Legal name of the shop'], ['address', 'Full shop address'], ['phone', 'Customer care phone'], ['whatsapp', 'WhatsApp number'], ['email', 'Email'], ['gstin', 'GSTIN'], ['officer', 'Grievance officer: name and phone'], ['seasonTitle', 'Name of the gift page'], ['codLimit', 'Cash on delivery limit, ₹'], ['shipFee', 'Delivery charge, ₹'], ['freeAbove', 'Free delivery from, ₹'], ['gst', 'GST on silver jewellery, %']];
  const details = () => { const left = ['phone', 'email', 'gstin', 'officer'].filter(k => !m.s[k]).length; return `${left ? `<p class="warn">${left} details customers must be able to see are still blank.</p>` : ''}<form data-form="details" class="flds">${F.map(([k, t]) => `<label class="fld${k === 'address' ? ' wide' : ''}" for="s-${k}">${t}<input id="s-${k}" data-s="${k}" value="${esc(m.set[k])}"></label>`).join('')}<label class="fld" for="s-theme">Shop colours<select id="s-theme" data-s="theme">${THEMES.map(([k, t]) => `<option value="${k}"${k === (m.set.theme || 'light') ? ' selected' : ''}>${t}</option>`).join('')}</select></label><button class="btn">Save details</button></form>`; };

  const photo = async file => { // shrink on the phone, then send
    const url = URL.createObjectURL(file), im = new Image(); try { im.src = url; await im.decode(); } catch { throw Error('That photo could not be opened. Try a JPG.'); } finally { URL.revokeObjectURL(url); }
    const k = Math.min(im.naturalWidth, im.naturalHeight), n = Math.min(1200, k), v = document.createElement('canvas'); v.width = v.height = n; const g = v.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, 0, 0, n, n); return v.toDataURL('image/jpeg', .86);
  };
  const done = async t => { await pull(); await reload(); paint(); say(t); };
  return {
    async enter() { m.no = ''; m.ask = ''; if (!c.me) { m.no = 'in'; return; } if (!c.admin) { m.no = 'no'; return; } await pull(); },
    view(c) {
      if (!c.me || !c.admin) return `<section class="wrap slim"><h1>Shop manager</h1><p>${c.me ? `${esc(c.me)} is not set as a manager, or the sign-in is more than 12 hours old. Sign out, then sign in again with the shop’s number.` : 'Sign in with the shop’s own number to see orders and change stock.'}</p>${c.me ? '<button class="btn" data-do="logout">Sign out</button>' : `<a class="btn" href="${c.href('account')}">Sign in</a>`}</section>`;
      return `<section class="mg"><h1>Shop manager</h1><nav class="tabs scroll" aria-label="Manager">${TABS.map(([r, t]) => `<a href="${c.href(r)}"${r === c.route ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>${c.route === 'manager-pieces' ? pieces() : c.route === 'manager-shop' ? details() : orders()}</section>`;
    },
    input(t) {
      if (t.dataset.e && t.type !== 'checkbox') { m.edit[t.dataset.e] = t.value; if (t.dataset.e === 'price') m.edit.sure = false; }
      else if (t.dataset.s && t.type !== 'checkbox') m.set[t.dataset.s] = t.value; else if (t.id === 'm-find') { m.q = t.value; paint(); }
    },
    async change(t) {
      try {
        if (t.type === 'checkbox' && m.edit && t.dataset.e) m.edit[t.dataset.e] = t.checked; else if (t.dataset.tag) m.edit.tags = t.checked ? [...m.edit.tags, t.dataset.tag] : m.edit.tags.filter(x => x !== t.dataset.tag);
        else if (t.dataset.s && t.type === 'checkbox') m.set[t.dataset.s] = t.checked;
        else if (t.id === 'e-photo' && t.files[0]) { say('Adding the photo'); m.edit.img = (await api('POST', 'admin/photo', { data: await photo(t.files[0]) })).img; paint(); say('Photo added. Save the piece to keep it.'); }
        else if (t.dataset.price) { const p = m.products.find(x => x.slug === t.dataset.price); try { await api('POST', 'admin/product', { ...p, price: t.value, stockWas: p.stock }); } catch (e) { if (!e.sure) throw e; m.edit = { ...structuredClone(p), price: t.value, stockWas: p.stock, sure: true }; paint(); document.querySelector('.edit').scrollIntoView({ block: 'start' }); return say(e.message.replace('Save again', 'Press Save piece')); } await done(`${p.name}: price saved.`); }
        else if (t.dataset.stock) { const p = m.products.find(x => x.slug === t.dataset.stock); await api('POST', 'admin/product', { ...p, stock: t.value, stockWas: p.stock }); await done(`${p.name}: stock saved.`); }
      } catch (e) { say(e.message); }
    },
    does: {
      show(d) { m.show = d.k; m.ask = ''; paint(); },
      async act(d) { if (d.act === 'cancel' && m.ask !== d.no) { m.ask = d.no; return paint(); } m.ask = ''; const awb = document.querySelector(`[data-awb="${CSS.escape(d.no)}"]`)?.value; await api('POST', 'admin/order', { no: d.no, action: d.act, awb }); await done(`${d.no} updated.`); },
      async book(d, b) { b.disabled = true; b.textContent = 'Booking'; try { const r = await api('POST', 'admin/book', { no: d.no }); await done(r.message); } catch (e) { await pull(); paint(); say(e.message); } },
      edit(d) { const p = m.products.find(x => x.slug === d.slug); m.edit = p ? { ...structuredClone(p), stockWas: p.stock } : structuredClone(blank); paint(); document.querySelector('.edit').scrollIntoView({ block: 'start' }); document.getElementById('e-name').focus({ preventScroll: true }); },
      shut() { m.edit = null; paint(); },
    },
    forms: {
      async details() { await api('POST', 'admin/settings', m.set); await done('Shop details saved.'); },
      async piece() { const n = m.edit.name; try { await api('POST', 'admin/product', m.edit); } catch (e) { if (e.sure) m.edit.sure = true; throw e; } m.edit = null; await done(`${n} saved.`); },
    },
  };
};
