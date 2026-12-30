// Starts the live shop: talks to our server and opens Razorpay's own payment window.
import { start } from './app.js';
const api = async (method, path, body) => {
  let r; try { r = await fetch('/api/' + path, { method, headers: method === 'POST' ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : method === 'POST' ? '{}' : undefined }); } catch { throw Error('No internet connection. Please try again.'); }
  const d = await r.json().catch(() => ({ error: 'The shop did not answer. Please try again.' }));
  if (!r.ok) throw Object.assign(Error(d.error || 'Something went wrong. Please try again.'), d); return d;
};
let lib; const razorpay = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = ok; s.onerror = () => { lib = null; no(Error('The payment page did not load. Please try again.')); }; document.head.append(s); });
api.pay = async (rz, opt) => { await razorpay(); return new Promise((ok, no) => new window.Razorpay({ ...opt, key: rz.key, order_id: rz.id, amount: rz.amount, currency: 'INR', handler: ok, modal: { ondismiss: () => no(Error('closed')) } }).open()); };
const routeOf = () => { try { return decodeURIComponent(location.pathname.slice(1).replace(/\/$/, '')) || 'home'; } catch { return 'missing'; } }, href = r => r === 'home' ? '/' : '/' + r;
let shop; const go = r => { history.pushState(null, '', href(r)); shop.enter(); };
start({ api, href, routeOf, go, root: '/' }).then(s => { shop = s; }); addEventListener('popstate', () => shop?.enter());
