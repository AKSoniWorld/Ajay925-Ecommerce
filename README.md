# Ajay 925 online shop

The customer shop, the shop manager and the server. It needs no other packages.

## 1. Put it on the server that runs the ERP

The shop is a separate app: its own folder, container, database and address. It cannot reach the ERP's database, and each of the two keeps running when the other is stopped.

1. In GoDaddy, open the DNS page of ajayjewellers.in and add an **A record**: name `925`, value = the same IP address that `erp` has. If `925` is already there with another value, change it. Leave the nameservers as they are.
2. On the server:

```
cd ~
git clone https://github.com/AKSoniWorld/Ajay925-Ecommerce.git ajay925
cd ajay925
bash deploy/install.sh check     # only looks and reports
bash deploy/install.sh           # installs
```

At the end it shows the user ID and password for the shop manager. Write them down.

In the ERP it changes one thing: it adds the shop's address to the ERP's `docker/Caddyfile`. The new text is tested first, a copy of the old file is kept in `deploy/saved/`, and the old file is put back if the ERP stops answering.

3. Open `https://925.ajayjewellers.in/manager` and sign in with them. Customers sign in with an SMS code. Until SMS is set up, you can read a customer's code on the server: `docker compose logs shop | grep code`

Later:

| To do this | Run this in the `ajay925` folder |
|---|---|
| Update the shop | `git pull && docker compose up -d --build` |
| Make a new manager password | `bash deploy/manager-login.sh` |
| Manager signs in by SMS code instead | `bash deploy/manager-login.sh off` |
| Read the log | `docker compose logs --tail 50 shop` |
| Use a change in `.env` | `docker compose up -d` |
| Repair the address, for example after an ERP update | `bash deploy/install.sh` |
| Stop the shop, keep its data | `docker compose down` |

Never add `-v` to `docker compose down`: it deletes the orders.

To take the shop's address out of the ERP again, delete the lines from `# ajay925 shop: begin` to `# ajay925 shop: end` in the ERP's `docker/Caddyfile`, then run `docker restart` with the name of the ERP's Caddy container.

## 2. Backups

The shop copies its database every day and keeps 14 copies, but on the same disk. Once a week, also take a copy to another computer:

```
docker compose cp shop:/data/backup ./copy
docker compose cp shop:/data/uploads ./copy/uploads
```

Then download the `copy` folder and delete it from the server. It holds customers' names, phone numbers and addresses, so keep it private.

## Another web server

If the web ports are held by Caddy or Nginx **outside** Docker, do not use the installer. Run `cp .env.example .env`, fill it in, run `docker compose up -d --build`, and send the address to port 8925.

Caddy:

```
925.ajayjewellers.in {
  reverse_proxy 127.0.0.1:8925
}
```

Nginx (then run `sudo certbot --nginx -d 925.ajayjewellers.in` for https):

```
server {
  server_name 925.ajayjewellers.in;
  client_max_body_size 5m;
  location / {
    proxy_pass http://127.0.0.1:8925;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

## 3. Connect the accounts

| Account | What to put in `.env` | What to enter on their site |
|---|---|---|
| Razorpay | Key ID, key secret, webhook secret | Webhook `https://925.ajayjewellers.in/api/hook/razorpay`, events `payment.authorized`, `payment.captured`, `order.paid` |
| MSG91 | Auth key, OTP template ID | An OTP template approved on DLT |
| Shiprocket | API user, pickup nickname, PIN code, webhook key | Webhook `https://925.ajayjewellers.in/api/hook/courier`, with the same key as token |

Put a value that has `$` or `#` in it between single quotes: `'pa$word'`. After changing `.env`, run `docker compose up -d`. The log shows what is on: `docker compose logs shop`.

- Without Razorpay keys, the shop takes cash on delivery only.
- Without MSG91, customers cannot sign in or order. For your own testing, set `SMS_MODE=log` and read the code with `docker compose logs shop`. Remove it before you open.
- Without Shiprocket, type tracking numbers in by hand.

## 4. Fill the shop

Open `https://925.ajayjewellers.in/manager` and sign in with the user ID and password.

1. **Categories**: change the name, picture, tile colour and order, hide a category, or add your own. A normal photo fills the tile; a picture with a clear background stands on the tile colour. Hiding a category also hides its pieces. Removing one first moves its pieces to another.
2. **Shop details**: phone, email, GSTIN, full address, grievance officer. Also choose the **shop colours** here: Soft light (the usual one), White and black, White black and blush, or one of five deeper sets.
3. **Pieces and stock**: 35 sample pieces are there, hidden. For each one you sell, add your own photo, price and stock, then tick "Show on the shop". Tick "Good for" (work, every day, party, festive) so it also appears under the four looks on the home page. Use square photos on one plain background, the same for every piece. The sample pictures are computer drawings, not your stock, so do not sell from them. Sizes are Indian: choose ring, bangle or length, then tick the sizes you sell. The item code (SKU) is made for you, or type your own; two pieces can never share one.
4. **QR labels**: print a label for every piece and size, on a 50 × 25 mm label printer or on A4 paper, and fix it to the piece.

## Packing an order

In **Shop manager > Orders**, scan the QR label on a piece. The shop shows which order needs it, oldest first. Or press **Scan and pack** on an order and scan its pieces. A wrong piece, a wrong size or one too many is refused, and **Mark packed** opens only when everything matches. Then print the packing slip.

Scan with the phone's camera, with a USB or Bluetooth scanner that types, or type the code, such as `A925-102/14`. A changed item code needs new labels.

## 5. Test before opening

Use Razorpay **test** keys. Place one paid order, one cash order, and one you leave unpaid for 30 minutes. Then change to live keys.

## How it works

- Every piece has one fixed price that you set, with GST included. It changes only when you change it. A very large change (less than half, or more than three times) has to be confirmed, in case of a typing slip.
- An order takes its stock at once. An unpaid online order gives it back after 30 minutes.
- If a payment arrives after that, the order goes through when stock is left. Otherwise it appears under "Needs you" for a refund.
- Refunds are made by you in Razorpay. The shop never sends money by itself.
- Customers can report a broken or wrong piece for 48 hours after delivery.

## Backups

The shop saves a copy of its database every day and keeps 14. Copy them off the VM too, with the photos:

```
docker compose cp shop:/data ./shop-backup
```

## For a developer

`npm start` runs it, `npm test` runs the tests with stand-ins for Razorpay, MSG91 and Shiprocket. `node tools/preview.mjs preview` builds the no-server preview. Shop rules are in `public/js/shop.js`, pages in `public/js/core.js`, the server in `server/`.
