// The shop's database: one SQLite file. Same interface as memoryDb in public/js/shop.js.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { PRODUCTS, SETTINGS } from '../public/js/data.js';
import { upgrade } from '../public/js/shop.js';
export function openDb(dir, showSamples) {
  mkdirSync(dir + '/uploads', { recursive: true }); mkdirSync(dir + '/backup', { recursive: true });
  const d = new DatabaseSync(dir + '/shop.db');
  d.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS product(slug TEXT PRIMARY KEY, pos INTEGER, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders(no TEXT PRIMARY KEY, id INTEGER, phone TEXT, status TEXT, key TEXT, rz TEXT, awb TEXT, body TEXT NOT NULL, UNIQUE(phone,key));
CREATE INDEX IF NOT EXISTS o_phone ON orders(phone); CREATE INDEX IF NOT EXISTS o_status ON orders(status); CREATE INDEX IF NOT EXISTS o_rz ON orders(rz); CREATE INDEX IF NOT EXISTS o_awb ON orders(awb);
CREATE TABLE IF NOT EXISTS otp(phone TEXT PRIMARY KEY, hash TEXT, tries INTEGER, till INTEGER);
CREATE TABLE IF NOT EXISTS session(hash TEXT PRIMARY KEY, phone TEXT, at INTEGER, till INTEGER);
CREATE TABLE IF NOT EXISTS hits(k TEXT, at INTEGER); CREATE INDEX IF NOT EXISTS h_k ON hits(k,at);`);
  const q = {}, sql = s => q[s] ||= d.prepare(s), all = (s, ...a) => sql(s).all(...a), one = (s, ...a) => sql(s).get(...a), run = (s, ...a) => sql(s).run(...a), J = r => r && JSON.parse(r.body);
  let deep = 0;
  const db = {
    products: () => all('SELECT body FROM product ORDER BY pos').map(J), product: k => J(one('SELECT body FROM product WHERE slug=?', k)),
    saveProduct: p => run('INSERT INTO product VALUES(?,(SELECT COALESCE(MIN(pos),0)-1 FROM product),?) ON CONFLICT(slug) DO UPDATE SET body=excluded.body', p.slug, JSON.stringify(p)),
    settings: () => J(one("SELECT body FROM kv WHERE k='settings'")), saveSettings: s => run("INSERT INTO kv VALUES('settings',?) ON CONFLICT(k) DO UPDATE SET body=excluded.body", JSON.stringify(s)),
    nextNo: () => { const n = +(one("SELECT body FROM kv WHERE k='no'")?.body || 1000) + 1; run("INSERT INTO kv VALUES('no',?) ON CONFLICT(k) DO UPDATE SET body=excluded.body", String(n)); return n; },
    order: no => J(one('SELECT body FROM orders WHERE no=?', no)), byRz: id => J(one('SELECT body FROM orders WHERE rz=?', id)), byAwb: a => J(one('SELECT body FROM orders WHERE awb=?', a)),
    saveOrder: o => run('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(no) DO UPDATE SET status=excluded.status, rz=excluded.rz, awb=excluded.awb, body=excluded.body', o.no, +o.no.slice(3), o.phone, o.status, o.key, o.rzId || null, o.awb || null, JSON.stringify(o)),
    ordersBy: f => { const k = ['phone', 'status'].filter(x => f[x]); return all(`SELECT body FROM orders ${k.length ? 'WHERE ' + k.map(x => x + '=?').join(' AND ') : ''} ORDER BY id DESC LIMIT 2000`, ...k.map(x => f[x])).map(J); },
    // all or nothing: a half-finished order can never be saved
    tx: fn => { if (deep) return fn(); d.exec('BEGIN IMMEDIATE'); deep = 1; try { const r = fn(); d.exec('COMMIT'); return r; } catch (e) { d.exec('ROLLBACK'); throw e; } finally { deep = 0; } },
    one, run, all,
    // true while the caller is within `max` tries in `ms`
    allow: (k, max, ms) => { const t = Date.now(); run('DELETE FROM hits WHERE k=? AND at<?', k, t - ms); if (one('SELECT COUNT(*) n FROM hits WHERE k=?', k).n >= max) return false; run('INSERT INTO hits VALUES(?,?)', k, t); return true; },
    backup: () => { const f = `${dir}/backup/shop-${new Date(Date.now() + 198e5).toISOString().slice(0, 10)}.db`; if (existsSync(f)) return ''; d.exec(`VACUUM INTO '${f.replaceAll("'", "''")}'`); readdirSync(dir + '/backup').filter(x => /^shop-.*\.db$/.test(x)).sort().slice(0, -14).forEach(x => rmSync(`${dir}/backup/${x}`)); return f; },
    clean: () => { const t = Date.now(); run('DELETE FROM hits WHERE at<?', t - 864e5); run('DELETE FROM otp WHERE till<?', t); run('DELETE FROM session WHERE till<?', t); },
    close: () => d.close(),
  };
  if (!one("SELECT 1 x FROM kv WHERE k='settings'")) db.tx(() => { PRODUCTS.forEach((p, i) => run('INSERT INTO product VALUES(?,?,?)', p.slug, i, JSON.stringify({ ...p, live: showSamples }))) // samples stay hidden until the shop adds its own photos, weights and stock
   ; db.saveSettings({ ...SETTINGS }); });
  for (const p of db.products()) if (p.price == null || /\bUS \d/.test(p.size)) db.saveProduct(upgrade(p, db.settings())); // from versions priced by the silver rate, or with US ring sizes
  for (const p of db.products()) if (/^img\/.+\.jpg$/.test(p.img)) db.saveProduct({ ...p, img: p.img.replace(/jpg$/, 'webp') }); // samples from the first version
  return db;
}
