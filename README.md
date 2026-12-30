# Ajay 925 online shop

The customer shop, the shop manager and the server, in one Docker container. It needs no other packages.

## 1. Put it on the Google Cloud VM

Copy this folder to the VM, then:

```
cd ajay925-shop
cp .env.example .env
nano .env                  # fill in SITE_URL and MANAGER_PHONES first
docker compose up -d --build
curl http://127.0.0.1:8925/health
```

The last line should answer `{"ok":true,...}`. It uses port 8925 on the VM only, so it does not touch the ERP.

## 2. Connect the web address

1. In GoDaddy, open the DNS page of ajayjewellers.in and add an **A record**: name `@`, value = the VM's public IP address. Add the same for `www` if you want it.
2. Send that address to the shop, in whichever web server already serves the ERP.

Caddy:

```
ajayjewellers.in {
  reverse_proxy 127.0.0.1:8925
}
```

Nginx (then run `sudo certbot --nginx -d ajayjewellers.in` for https):

```
server {
  server_name ajayjewellers.in;
  client_max_body_size 5m;
  location / {
    proxy_pass http://127.0.0.1:8925;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

If the ERP's web server runs inside Docker, `127.0.0.1` there means that container. Put both on one Docker network and use `http://shop:8925`.

## 3. Connect the accounts

| Account | What to put in `.env` | What to enter on their site |
|---|---|---|
| Razorpay | Key ID, key secret, webhook secret | Webhook `https://ajayjewellers.in/api/hook/razorpay`, events `payment.authorized`, `payment.captured`, `order.paid` |
| MSG91 | Auth key, OTP template ID | An OTP template approved on DLT |
| Shiprocket | API user, pickup nickname, PIN code, webhook key | Webhook `https://ajayjewellers.in/api/hook/courier`, with the same key as token |

After changing `.env`, run `docker compose up -d`. The log shows what is on: `docker compose logs shop`.

- Without Razorpay keys, the shop takes cash on delivery only.
- Without MSG91, nobody can sign in. For your own testing, set `SMS_MODE=log` and read the code with `docker compose logs shop`. Remove it before you open.
- Without Shiprocket, type tracking numbers in by hand.

## 4. Fill the shop

Open `https://ajayjewellers.in/manager` and sign in with a manager number.

1. **Shop details**: phone, email, GSTIN, full address, grievance officer. Also choose the **shop colours** here: Soft light (the usual one), White and black, White black and blush, or one of five deeper sets.
2. **Pieces and stock**: 35 sample pieces are there, hidden. For each one you sell, add your own photo, price and stock, then tick "Show on the shop". Tick "Good for" (work, every day, party, festive) so it also appears under the four looks on the home page. Use square photos on one plain background, the same for every piece. The sample pictures are computer drawings, not your stock, so do not sell from them.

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
