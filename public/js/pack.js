// The owner's side: QR labels for pieces, and packing an order by scanning them, so the right piece goes to the right customer.
import { inr, esc, sizes, indian, catName } from './core.js';
import { qrSvg, qrText, pieceCode, readCode, tally, needs, labelSizes as kinds } from './qr.js';

export default ({ m, c, api, paint, say, done, src }) => {
  Object.assign(m, { pack: null, hit: null, cam: false, msg: null, n: {}, tq: '', price: true, paper: 'roll' }); try { m.paper = localStorage.getItem('a925-paper') || 'roll'; } catch { }
  const site = c.demo ? 'https://925.ajayjewellers.in' : location.origin, day = iso => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  const sized = l => l.size ? indian(l.size) : '', key = (p, s) => p.slug + '|' + s;

  // ---- printing. Only the labels or the slip are printed, at their real size.
  const print = (html, page) => {
    if (c.demo) return say('This is a preview. In the live shop, this opens the print window.');
    document.getElementById('print')?.remove(); const d = document.createElement('div'); d.id = 'print'; d.innerHTML = `<style>@page{${page}}</style>${html}`; document.body.append(d); addEventListener('afterprint', () => d.remove(), { once: true }); window.print();
  };
  const label = (p, s) => `<div class="lb">${qrSvg(qrText(site, pieceCode(p, s)))}<div><b>${esc(p.name)}</b>${s ? `<strong>${/^[\d.]+$/.test(s) ? 'Size ' : ''}${esc(s)}</strong>` : p.size ? `<span>${esc(p.size)}</span>` : ''}<span class="sku">${esc(p.sku)}</span><span>${m.price ? `<b>${inr(p.price)}</b> ` : ''}925 silver</span></div></div>`;
  const chosen = () => m.products.flatMap(p => kinds(p).flatMap(s => Array.from({ length: Math.min(200, +m.n[key(p, s)] || 0) }, () => [p, s])));
  const slip = o => `<div class="slip"><div class="top2">${qrSvg(qrText(site, o.no))}<div><b class="big2">Ajay 925</b><span>Order <b>${esc(o.no)}</b></span><span>${day(o.at)}</span></div></div>
<p><small>Send to</small><br><b>${esc(o.address.name)}</b><br>${esc([o.address.line1, o.address.line2].filter(Boolean).join(', '))}<br>${esc(o.address.city)}, ${esc(o.address.state)} <b>${esc(o.address.pin)}</b><br>Phone ${esc(o.phone)}</p>
<table>${o.lines.map(l => `<tr><td>${l.qty} ×</td><td><b>${esc(l.name)}</b><br>${esc(l.sku)}${sized(l) ? `, <b>${/^[\d.]+$/.test(sized(l)) ? 'size ' : ''}${esc(sized(l))}</b>` : ''}</td></tr>`).join('')}</table>
<p class="cash">${o.pay === 'cod' ? `Collect <b>${inr(o.total)}</b> in cash` : 'Paid online. Collect nothing.'}</p><p><small>Broken or wrong piece? Tell us within 48 hours of delivery${m.s.phone ? `: ${esc(m.s.phone)}` : ''}.</small></p></div>`;

  // ---- scanning: the phone's camera, a barcode scanner that types, or the keyboard
  let stream = null, video = null, reader = null, last = '', lastAt = 0;
  const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = video = null; m.cam = false; };
  const show = () => { paint(); const box = document.getElementById('cam'); if (box && video && !box.contains(video)) box.replaceChildren(video); };
  const look = async () => {
    if (!video) return; if (!document.getElementById('cam')) return stop();
    try { if (video.readyState >= 2 && video.videoWidth) { const t = await reader(video); if (t && (t !== last || Date.now() - lastAt > 2500)) { last = t; lastAt = Date.now(); await take(t); } else if (t) lastAt = Math.max(lastAt, Date.now() - 1500); } } catch { } setTimeout(look, 160);
  };
  const open = async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw Error('This browser gives no camera. Type the code, or use a barcode scanner.');
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }); } catch (e) { throw Error(c.demo ? 'The preview cannot use the camera. Type a code, such as A925-129.' : e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your browser, then try again.' : 'No camera was found. Type the code, or use a barcode scanner.'); }
    if (!reader) {
      const own = 'BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats().catch(() => [])).includes('qr_code') && new BarcodeDetector({ formats: ['qr_code'] });
      if (own) reader = async v => (await own.detect(v))[0]?.rawValue; else { await import('./vendor/jsqr.js'); const j = window.jsQR.default || window.jsQR, k = document.createElement('canvas'), g = k.getContext('2d', { willReadFrequently: true }); let turn = 0; reader = async v => { // camera grain confuses jsQR, so try the middle made smaller, then larger, then the whole picture
          const W = v.videoWidth, H = v.videoHeight, mid = Math.min(W, H) * .9, [w, h, to] = [[mid, mid, 480], [mid, mid, 960], [W, H, 720]][turn++ % 3], f = to / Math.max(w, h); k.width = w * f; k.height = h * f; g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, k.width, k.height); return j(g.getImageData(0, 0, k.width, k.height).data, k.width, k.height, { inversionAttempts: 'dontInvert' })?.data;
        }; }
    }
    video = document.createElement('video'); Object.assign(video, { muted: true, playsInline: true, autoplay: true, srcObject: stream }); video.setAttribute('playsinline', ''); m.cam = true; last = ''; show(); await video.play().catch(() => { }); look();
  };
  const tell = (good, text) => { m.msg = { good, text }; try { navigator.vibrate?.(good ? 60 : [90, 70, 90]); } catch { } show(); };
  const order = no => m.orders.find(o => o.no === no);
  const begin = (o, codes = []) => { m.hit = null; m.pack = { no: o.no, codes }; };
  async function take(text) { // one code, from any of the three
    text = String(text || '').trim(); if (!text) return; const o = m.pack && order(m.pack.no);
    if (o && !m.pack.done) { const h = readCode(text, m.products), t = tally(o.lines, [...m.pack.codes, text], m.products); if (t.wrong) return tell(false, t.wrong); m.pack.codes.push(text); return tell(true, t.all ? 'Everything matches this order.' : `Right piece: ${h.p.name}. Scan the next one.`); }
    const h = readCode(text, m.products); m.pack = null; m.hit = null;
    if (h.order) { const x = order(h.order); if (!x) return tell(false, `${h.order} was not found.`); if (x.status === 'placed') { begin(x); return tell(true, `${x.no}. Now scan its pieces.`); } m.hit = { list: [x], text: `${x.no}` }; return tell(true, `${x.no} was found.`); }
    if (!h.p) return tell(false, 'That code is not from your shop.'); if (h.need) return tell(false, `${h.p.name} comes in several sizes. Scan its label, or type ${h.p.sku}/${sizes(h.p)[0]}`);
    const list = m.orders.filter(x => x.status === 'placed' && needs(x, h)).sort((a, b) => a.at < b.at ? -1 : 1), what = h.p.name + (sizes(h.p).length ? `, size ${h.size}` : '');
    if (!list.length) return tell(false, `No waiting order needs ${what}.`); if (list.length === 1) { begin(list[0], [text]); return tell(true, tally(list[0].lines, [text], m.products).all ? `${what} goes to ${list[0].address.name}. Everything matches this order.` : `${what} goes to ${list[0].address.name}. Scan the next piece.`); }
    m.hit = { list, text: what }; tell(true, `${list.length} orders need ${what}. The oldest is first.`);
  }
  const bar = () => `<form class="scan" data-form="scan"><label class="fld" for="sc">Scan a QR label, or type its code<input id="sc" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="A925-102/14"></label><button class="btn">Go</button><button type="button" class="btn ghost" data-do="cam">${m.cam ? 'Stop camera' : 'Use camera'}</button></form>${m.cam ? '<div id="cam" class="cam" data-live></div>' : ''}${m.msg ? `<p role="status" class="tell ${m.msg.good ? 'good' : 'bad'}">${esc(m.msg.text)}</p>` : ''}`;
  const packing = o => {
    const t = tally(o.lines, m.pack.codes, m.products), a = o.address, photo = l => m.products.find(p => p.slug === l.slug)?.img || l.img;
    return `<div class="packing"><h2>${m.pack.done ? `${esc(o.no)} is packed` : `Pack ${esc(o.no)}`}</h2><p>For <b>${esc(a.name)}</b>, ${esc(a.city)} ${esc(a.pin)}. ${o.pay === 'cod' ? `Collect ${inr(o.total)} in cash.` : 'Paid online.'}</p>${m.pack.done ? '' : bar()}
<ul>${o.lines.map((l, i) => { const ok = m.pack.done || t.got[i] === l.qty; return `<li class="${ok ? 'yes' : ''}"><img src="${esc(src(photo(l)))}" alt="" width="900" height="900"><div><b>${esc(l.name)}</b>${sized(l) ? `<strong>${/^[\d.]+$/.test(sized(l)) ? 'Size ' : ''}${esc(sized(l))}</strong>` : ''}<small>${esc(l.sku)}</small></div><p>${ok ? '✓ ' : ''}${m.pack.done ? l.qty : `${t.got[i]} of ${l.qty}`}</p></li>`; }).join('')}</ul>
<div class="do">${m.pack.done ? `<button class="btn" data-do="slip" data-no="${esc(o.no)}">Print packing slip</button><button class="btn ghost" data-do="unpack">Next order</button>` : `<button class="btn" data-do="packed"${t.all ? '' : ' disabled'}>Mark packed</button><button class="btn ghost" data-do="unpack">Close</button>${t.all ? '' : `<button class="lnk" data-do="unscanned">${m.pack.sure ? 'Yes, pack it without scanning' : 'Pack without scanning'}</button>`}`}</div></div>`;
  };
  const labels = () => {
    const q = m.tq.toLowerCase(), l = m.products.filter(p => (p.name + ' ' + p.sku + ' ' + catName(m.s, p.cat)).toLowerCase().includes(q)), all = chosen();
    return `<div class="tools"><p>Every piece and size has its own QR code. Print it, and tie or stick it to the piece.</p></div>
<div class="tools"><label class="fld" for="t-find">Find a piece<input id="t-find" value="${esc(m.tq)}"></label><label class="fld" for="t-paper">Print on<select id="t-paper"><option value="roll"${m.paper === 'roll' ? ' selected' : ''}>Label printer, 50 × 25 mm</option><option value="a4"${m.paper === 'a4' ? ' selected' : ''}>A4 paper, cut by hand</option></select></label><label class="chk"><input type="checkbox" id="t-price"${m.price ? ' checked' : ''}>Show price</label><button class="btn" data-do="labels"${all.length ? '' : ' disabled'}>${all.length ? `Print ${all.length} ${all.length === 1 ? 'label' : 'labels'}` : 'Print labels'}</button></div>
<div class="row more"><button class="lnk" data-do="one">One for every piece shown on the website</button>${all.length ? '<button class="lnk" data-do="none">Clear all</button>' : ''}</div>
${all.length ? `<div class="labels">${all.filter((x, i) => all.findIndex(y => y[0] === x[0] && y[1] === x[1]) === i).slice(0, 6).map(([p, s]) => label(p, s)).join('')}</div>` : ''}
${l.map(p => `<div class="tagrow${p.live ? '' : ' off'}"><img src="${esc(src(p.img))}" alt="" width="900" height="900" loading="lazy"><div><b>${esc(p.name)}</b><small>${esc(p.sku)}${p.live ? '' : ', hidden'}</small></div><div class="ns">${kinds(p).map(s => `<label for="n-${esc(key(p, s))}">${s ? esc(s) : 'Labels'}<input id="n-${esc(key(p, s))}" data-n="${esc(key(p, s))}" inputmode="numeric" maxlength="3" value="${esc(m.n[key(p, s)] || '')}" placeholder="0"></label>`).join('')}</div></div>`).join('')}`;
  };
  const pack = async codes => { const o = order(m.pack.no); await api('POST', 'admin/order', { no: o.no, action: 'packed', ...(codes ? { codes } : {}) }); stop(); m.msg = null; m.pack.done = true; await done(`${o.no} is packed.`); };
  return {
    stop, slip, packing: () => { const o = m.pack && order(m.pack.no); return o ? packing(o) : ''; }, bar, labels, take,
    input(t) { if (t.dataset.n) { m.n[t.dataset.n] = t.value.replace(/\D/g, ''); paint(); return true; } if (t.id === 't-find') { m.tq = t.value; paint(); return true; } },
    change(t) { if (t.id === 't-paper') { m.paper = t.value; try { localStorage.setItem('a925-paper', t.value); } catch { } paint(); return true; } if (t.id === 't-price') { m.price = t.checked; paint(); return true; } return !!t.dataset.n || t.id === 'sc'; },
    does: {
      async cam() { if (m.cam) { stop(); paint(); } else await open(); },
      pack(d) { begin(order(d.no)); m.msg = null; paint(); scrollTo(0, 0); document.getElementById('sc')?.focus({ preventScroll: true }); },
      unpack() { stop(); m.pack = m.msg = m.hit = null; paint(); }, unfind() { m.hit = m.msg = null; paint(); },
      packed: () => pack(m.pack.codes), unscanned: () => m.pack.sure ? pack() : (m.pack.sure = true, paint()),
      slip(d) { print(slip(order(d.no)), m.paper === 'a4' ? 'size:A4;margin:12mm' : 'size:100mm 150mm;margin:4mm'); },
      one() { for (const p of m.products) if (p.live) for (const s of kinds(p)) m.n[key(p, s)] ||= '1'; paint(); }, none() { m.n = {}; paint(); },
      labels() { const l = chosen(); print(`<div class="${m.paper}">${l.map(([p, s]) => label(p, s)).join('')}</div>`, m.paper === 'a4' ? 'size:A4;margin:8mm' : 'size:50mm 25mm;margin:0'); },
    },
    forms: { async scan(f) { const i = f.querySelector('#sc'), v = i.value; i.value = ''; await take(v); document.getElementById('sc')?.focus({ preventScroll: true }); } },
  };
};
