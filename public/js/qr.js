// QR codes for piece labels and packing slips, and the rules that match a scanned piece to an order.
// Used by the browser and the server. The QR is a web address, so any phone camera can open it too:
//   HTTPS://925.AJAYJEWELLERS.IN/Q/A925-102/14   item code, then the size when a piece comes in several
import { sizes, indian } from './core.js';

export const sizeCode = s => indian(s).toUpperCase().replace(/[^0-9A-Z.]+/g, '-').replace(/^-|-$/g, '');
export const pieceCode = (p, size = '') => p.sku.toUpperCase() + (size ? '/' + sizeCode(size) : '');
export const qrText = (site, code) => `${site}/q/${code}`.toUpperCase();

// What was scanned or typed? An order, a piece (with its size), or something else.
export function readCode(text, products) {
  let t = String(text ?? '').trim(); const m = /\/q\/(.+)$/i.exec(t); if (m) t = m[1]; try { t = decodeURIComponent(t); } catch { } t = t.toUpperCase().replace(/\s*\/\s*/g, '/').slice(0, 80);
  const o = /^AJ[- ]?(\d{1,9})$/.exec(t); if (o) return { order: 'AJ-' + o[1] };
  const p = products.filter(x => { const k = x.sku.toUpperCase(); return t === k || t.startsWith(k) && /[\/ -]/.test(t[k.length]); }).sort((a, b) => b.sku.length - a.sku.length)[0]; if (!p) return {};
  const size = sizeCode(t.slice(p.sku.length)), opts = sizes(p); return { p, size, need: opts.length > 0 && !size };
}
// the sizes that get a label of their own; a lone ring, bangle or length size is still written into the code
export const labelSizes = p => sizes(p).length ? sizes(p) : /^[\d.]+( inch)?$/.test(p.size) ? [p.size] : [''];
const real = s => /^[\d.]+(-INCH)?$/.test(s), have = h => h.size || sizeCode(h.p.size);
// the same piece, and the same size, also when that size is no longer offered in the shop
const fits = (l, h) => { const a = sizeCode(l.size), b = have(h); return l.slug === h.p.slug && (a === b || !(sizes(h.p).length ? a : real(a) && real(b))); };
// Counts scanned codes against an order. `wrong` says in plain words why the last one does not belong.
export function tally(lines, codes, products) {
  const got = lines.map(() => 0); let wrong = '';
  for (const code of codes) {
    const h = readCode(code, products), same = h.p && lines.filter(l => l.slug === h.p.slug); wrong = '';
    if (h.order) wrong = 'That is the slip of an order, not a piece.';
    else if (!h.p) wrong = 'That code is not from your shop.';
    else if (!same.length) wrong = `Wrong piece. ${h.p.name} is not in this order.`;
    else if (h.need) wrong = `${h.p.name} comes in several sizes. Scan the label on the piece, or type its size too: ${h.p.sku}/${sizeCode(same[0].size)}`;
    else { const i = lines.findIndex((l, i) => fits(l, h) && got[i] < l.qty); if (i >= 0) got[i]++; else wrong = same.some(l => fits(l, h)) ? `You already have enough of ${h.p.name}.` : `Wrong size. This is size ${have(h)}, the order needs size ${same.map(l => indian(l.size)).join(' and ')}.`; }
  }
  return { got, wrong, all: got.every((n, i) => n === lines[i].qty) };
}
export const needs = (o, h) => o.lines.some(l => fits(l, h));

// ---- the QR code itself: versions 1 to 10, error correction M
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5], TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346], AL = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const mul = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) { r = r << 1 ^ (r >> 7) * 0x11d; if (b >> i & 1) r ^= a; } return r; };
export function qr(text) {
  const alnum = [...text].every(c => AL.includes(c)), raw = alnum ? [...text].map(c => AL.indexOf(c)) : [...new TextEncoder().encode(text)], n = raw.length, room = v => TOTAL[v] - EC[v] * BLOCKS[v];
  let ver = 1; for (; ver <= 10; ver++) { const count = alnum ? ver < 10 ? 9 : 11 : ver < 10 ? 8 : 16; if (4 + count + (alnum ? (n >> 1) * 11 + (n & 1) * 6 : n * 8) <= room(ver) * 8) break; } if (ver > 10) throw Error('That is too long for a label.');
  const bits = [], put = (v, len) => { for (let i = len - 1; i >= 0; i--) bits.push(v >> i & 1); };
  if (alnum) { put(2, 4); put(n, ver < 10 ? 9 : 11); for (let i = 0; i < n; i += 2) i + 1 < n ? put(raw[i] * 45 + raw[i + 1], 11) : put(raw[i], 6); } else { put(4, 4); put(n, ver < 10 ? 8 : 16); raw.forEach(b => put(b, 8)); }
  put(0, Math.min(4, room(ver) * 8 - bits.length)); while (bits.length % 8) bits.push(0); const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; data.length < room(ver); i++) data.push(i % 2 ? 0x11 : 0xec);
  // error correction, block by block, then woven together
  const ec = EC[ver], nb = BLOCKS[ver], gen = Array(ec).fill(0); gen[ec - 1] = 1; let root = 1; for (let i = 0; i < ec; i++) { for (let j = 0; j < ec; j++) gen[j] = mul(gen[j], root) ^ (gen[j + 1] || 0); root = mul(root, 2); }
  const small = nb - room(ver) % nb, len = Math.floor(room(ver) / nb), blocks = []; let at = 0;
  for (let b = 0; b < nb; b++) { const d = data.slice(at, at += len + (b >= small)), r = Array(ec).fill(0); for (const x of d) { const f = x ^ r.shift(); r.push(0); gen.forEach((g, i) => { r[i] ^= mul(g, f); }); } blocks.push([d, r]); }
  const code = []; for (let i = 0; i <= len; i++) for (const [d] of blocks) if (i < d.length) code.push(d[i]); for (let i = 0; i < ec; i++) for (const [, r] of blocks) code.push(r[i]);
  // the fixed patterns
  const N = ver * 4 + 17, M = Array.from({ length: N }, () => Array(N).fill(0)), F = Array.from({ length: N }, () => Array(N).fill(false)), set = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) { M[y][x] = +!!v; F[y][x] = true; } };
  for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [N - 4, 3], [3, N - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  const pos = ver === 1 ? [] : ver < 7 ? [6, N - 7] : [6, (N - 1) / 2, N - 7]; pos.forEach((cy, a) => pos.forEach((cx, b) => { const e = pos.length - 1; if (a === 0 && b === 0 || a === 0 && b === e || a === e && b === 0) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
  const format = mask => { let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const f = (mask << 10 | r) ^ 0x5412, b = i => f >> i & 1; for (let i = 0; i <= 5; i++) set(8, i, b(i)); set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, b(i)); for (let i = 0; i < 8; i++) set(N - 1 - i, 8, b(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, b(i)); set(8, N - 8, 1); };
  format(0); if (ver >= 7) { let r = ver; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; const v = ver << 12 | r; for (let i = 0; i < 18; i++) { const a = N - 11 + i % 3, b = Math.floor(i / 3); set(a, b, v >> i & 1); set(b, a, v >> i & 1); } }
  let k = 0; for (let right = N - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let v = 0; v < N; v++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1 & 2) === 0 ? N - 1 - v : v; if (!F[y][x] && k < code.length * 8) { M[y][x] = code[k >> 3] >> 7 - (k & 7) & 1; k++; } } }
  // the mask that is easiest for a camera to read
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = m => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!F[y][x] && MASK[m](x, y) === 0) M[y][x] ^= 1; };
  const cost = () => { let s = 0, dark = 0; for (const get of [(a, b) => M[a][b], (a, b) => M[b][a]]) for (let a = 0; a < N; a++) { let run = 0, last = -1, line = ''; for (let b = 0; b < N; b++) { const v = get(a, b); line += v; if (v === last) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { last = v; run = 1; } } for (const p of ['10111010000', '00001011101']) for (let i = line.indexOf(p); i >= 0; i = line.indexOf(p, i + 1)) s += 40; } for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { dark += M[y][x]; if (x && y && M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) s += 3; } return s + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10; };
  let best = 0, low = Infinity; for (let m = 0; m < 8; m++) { flip(m); format(m); const s = cost(); if (s < low) { low = s; best = m; } flip(m); } flip(best); format(best); return M;
}
// one black shape on white, with the quiet border that scanners need
export const qrSvg = text => { const M = qr(text), n = M.length + 8; let d = ''; M.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x]) { let w = 1; while (row[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; } }); return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${d}"/></svg>`; };
