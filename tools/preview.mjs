// Builds the preview page (no server): node tools/preview.mjs <folder>
import { mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { render } from '../public/js/core.js';
import { PRODUCTS, SETTINGS } from '../public/js/data.js';
const out = process.argv[2] || 'preview', root = new URL('..', import.meta.url).pathname; mkdirSync(out, { recursive: true });
for (const d of ['css', 'img', 'js']) cpSync(root + 'public/' + d, out + '/' + d, { recursive: true, filter: f => !f.endsWith('live.js') });
const c = { products: PRODUCTS, s: { ...SETTINGS, online: true }, me: '', bag: [], ui: {}, root: '', href: r => '#' + r, saved: [], route: 'home', demo: true };
writeFileSync(out + '/index.html', `<!DOCTYPE html>
<html lang="en-IN" data-look="light"><head><meta charset="utf-8"><title>Ajay 925 online shop</title>
<meta name="claude:search" content="Online shop for Ajay 925 sterling silver jewellery: home page, ten categories, search and filters, product pages, bag, checkout with cash on delivery or online payment, order tracking and an owner's shop manager for orders, prices and stock. White, black and very pale tints behind silver pieces, big wide lettering, giant chrome 925, a budget slider and a ring to turn. A preview: sample prices, no real orders.">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zalando+Sans+Expanded:wght@500;600;700&family=Zalando+Sans:wght@400;500;600;700&display=swap"><link rel="stylesheet" href="css/shop.css"></head>
<body><div id="app">${render(c)}</div><div id="toast" role="status" hidden></div>
<dialog id="payment" aria-labelledby="pay-t"><form method="dialog"><h2 id="pay-t">Razorpay opens here</h2><p>On the live shop your customer pays <b></b> by UPI, card or netbanking in Razorpay’s own window. This is a preview, so no money moves.</p><button class="btn" value="paid">Continue as paid</button><button class="btn ghost" value="">Close without paying</button></form></dialog>
<script type="module" src="js/demo.js"></script></body></html>`);
console.log('Preview built in', out);
