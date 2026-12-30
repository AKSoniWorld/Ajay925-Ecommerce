// The outside services: Razorpay (money), MSG91 (SMS), Shiprocket (courier).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cfg } from './config.js';
import { Bad } from '../public/js/shop.js';
const call = async (what, url, opt = {}) => {
  let r; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(15000) }); } catch (e) { console.error(what, 'unreachable:', e.message); throw new Bad(`${what} did not answer. Please try again in a minute.`, 502); }
  const d = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, d };
};
const json = { 'content-type': 'application/json' }, same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
export const hmac = (key, text) => createHmac('sha256', key).update(text).digest('hex');

// ---- Razorpay
const rz = async (method, path, body) => {
  const r = await call('Razorpay', cfg.rz.url + path, { method, headers: { ...json, authorization: 'Basic ' + Buffer.from(cfg.rz.id + ':' + cfg.rz.secret).toString('base64') }, body: body && JSON.stringify(body) });
  if (!r.ok) { console.error('Razorpay', path, r.status, r.d.error?.description); throw Object.assign(new Bad('The payment could not be processed. Please try again.', 502), { why: r.d.error?.description }); } return r.d;
};
export const newPayment = o => rz('POST', '/orders', { amount: o.total * 100, currency: 'INR', receipt: o.no, notes: { order: o.no } });
export const goodCheckout = (rzId, payId, sig) => same(hmac(cfg.rz.secret, rzId + '|' + payId), sig);
export const goodHook = (raw, sig) => same(hmac(cfg.rz.hook, raw), sig);
// Ask Razorpay itself whether the money is there, for this order and this amount. Capture it if needed.
export async function settled(o, payId) {
  if (!/^pay_\w{5,40}$/.test(payId)) throw new Bad('That payment was not found.');
  const mine = p => p.order_id === o.rzId && p.amount === o.total * 100 && p.currency === 'INR';
  let p = await rz('GET', '/payments/' + payId); if (!mine(p)) throw new Bad('That payment does not match this order.');
  if (p.status === 'authorized') { try { p = await rz('POST', `/payments/${payId}/capture`, { amount: p.amount, currency: 'INR' }); } catch { p = await rz('GET', '/payments/' + payId); } } // it may have been captured a moment ago
  return p.status === 'captured' && mine(p);
}
// ---- MSG91
export async function sendOtp(phone, code) {
  if (cfg.sms === 'log') return console.log(`[SMS_MODE=log] code for ${phone}: ${code}`);
  if (cfg.sms === 'off') throw new Bad('SMS sign-in is not set up yet.', 503);
  const r = await call('The SMS service', `${cfg.msg91.url}/otp?${new URLSearchParams({ template_id: cfg.msg91.otp, mobile: '91' + phone, otp: code, otp_expiry: '10' })}`, { method: 'POST', headers: { ...json, authkey: cfg.msg91.key }, body: '{}' });
  if (r.d.type !== 'success') { console.error('MSG91', r.status, r.d.message); throw new Bad('The SMS could not be sent. Please try again.', 502); }
}
export async function notify(o, kind) { // never holds up an order
  const t = cfg.msg91[kind]; if (cfg.sms !== 'msg91' || !t) return;
  try { const r = await call('The SMS service', cfg.msg91.url + '/flow', { method: 'POST', headers: { ...json, authkey: cfg.msg91.key }, body: JSON.stringify({ template_id: t, recipients: [{ mobiles: '91' + o.phone, order: o.no, amount: String(o.total), tracking: o.awb || '' }] }) }); if (r.d.type !== 'success') console.error('MSG91 message', r.d.message); } catch { }
}
// ---- Shiprocket
let token = '', tokenTill = 0;
const sr = async (method, path, body, again = true) => {
  if (Date.now() > tokenTill) { const r = await call('Shiprocket', cfg.sr.url + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: cfg.sr.email, password: cfg.sr.password }) }); if (!r.d.token) throw new Bad('Shiprocket sign-in failed. Check the API user in the .env file.', 502); token = r.d.token; tokenTill = Date.now() + 8 * 864e5; }
  const r = await call('Shiprocket', cfg.sr.url + path, { method, headers: { ...json, authorization: 'Bearer ' + token }, body: body && JSON.stringify(body) });
  if (r.status === 401 && again) { tokenTill = 0; return sr(method, path, body, false); } return r;
};
const kilos = o => Math.max(.1, Math.ceil((o.lines.reduce((a, l) => a + l.weight * l.qty, 0) + 60) / 50) * .05).toFixed(2); // pieces plus box
export async function checkPin(pin) {
  const ask = cod => sr('GET', '/courier/serviceability/?' + new URLSearchParams({ pickup_postcode: cfg.sr.pin, delivery_postcode: pin, weight: '0.2', cod: String(cod) }));
  const [a, b] = await Promise.all([ask(0), ask(1)]), list = x => x.d?.data?.available_courier_companies || []; if (![200, 404].includes(a.status)) throw new Bad('We could not check that PIN code just now.', 502);
  const days = list(a).map(x => +x.estimated_delivery_days).filter(x => x > 0); return { ok: list(a).length > 0, cod: list(b).length > 0, days: days.length ? Math.min(...days) : 0 };
}
export async function makeShipment(o, shopEmail) {
  const a = o.address, [first, ...last] = a.name.split(' ');
  const r = await sr('POST', '/orders/create/adhoc', {
    order_id: o.no, order_date: new Date(Date.parse(o.at) + 198e5).toISOString().slice(0, 16).replace('T', ' '), pickup_location: cfg.sr.pickup,
    billing_customer_name: first, billing_last_name: last.join(' '), billing_address: a.line1, billing_address_2: a.line2, billing_city: a.city, billing_pincode: a.pin, billing_state: a.state, billing_country: 'India', billing_email: a.email || shopEmail, billing_phone: o.phone, shipping_is_billing: true,
    order_items: o.lines.map(l => ({ name: l.name, sku: l.sku + (l.size ? ' ' + l.size : ''), units: l.qty, selling_price: l.unit, hsn: 7113 })), payment_method: o.pay === 'cod' ? 'COD' : 'Prepaid', shipping_charges: o.ship, sub_total: o.sub, length: 15, breadth: 12, height: 6, weight: kilos(o),
  });
  if (!r.d.shipment_id) { console.error('Shiprocket order', r.status, JSON.stringify(r.d).slice(0, 400)); throw new Bad('Shiprocket did not accept the order: ' + (Object.values(r.d.errors || {}).flat()[0] || r.d.message || 'check the address') + '.', 502); }
  return { shipmentId: r.d.shipment_id, srId: r.d.order_id };
}
export async function bookCourier(shipmentId) {
  const r = await sr('POST', '/courier/assign/awb', { shipment_id: shipmentId }), d = r.d?.response?.data; if (!d?.awb_code) { console.error('Shiprocket AWB', r.status, JSON.stringify(r.d).slice(0, 400)); throw new Bad('Shiprocket has the order but gave no courier: ' + (d?.awb_assign_error || r.d?.message || 'check your wallet balance') + '.', 502); }
  const p = await sr('POST', '/courier/generate/pickup', { shipment_id: [shipmentId] }).catch(() => ({ ok: false })); return { awb: String(d.awb_code), courier: d.courier_name || '', pickup: p.ok };
}
