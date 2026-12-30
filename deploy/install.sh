#!/usr/bin/env bash
# Puts the Ajay 925 shop on the server that already runs the ERP, as a separate app with its own data.
#
#   bash deploy/install.sh check     only looks and reports, changes nothing
#   bash deploy/install.sh           installs, or repairs the connection. Safe to run again.
#
# In the ERP it changes one thing: it adds the shop's web address to the ERP's Caddyfile. The new text is tested before
# it is used, a copy of the old file is kept in deploy/saved/, and the old file is put back if the ERP stops answering.
set -euo pipefail
cd "$(dirname "$0")/.."
MODE=${1:-install}; case "$MODE" in check|install) ;; *) echo "Use: bash deploy/install.sh [check]"; exit 2;; esac
ok()   { echo "  OK    $*"; }
note() { echo "  NOTE  $*"; }
stop() { echo "  STOP  $*" >&2; exit 1; }
get()  { sed -n "s/^$1=//p" "$ENVF" | tail -1; }                                  # read one line of .env
put()  { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '%s=%s\n' "$1" "$2" >> .env; fi; }
site() { curl -fsS -m 10 --resolve "$1:443:127.0.0.1" "https://$1/health" >/dev/null 2>&1; }

echo "1. This server"
command -v curl >/dev/null || stop "curl is missing. Run: sudo apt-get install -y curl"
docker compose version >/dev/null 2>&1 || stop "Docker with the compose plugin is missing."
docker info >/dev/null 2>&1 || stop "Docker does not answer this user. Run: sudo usermod -aG docker \$USER   then log out and in again."
ok "Docker answers"
mem=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo); disk=$(df -Pm . | awk 'NR==2{print $4}')
[ "$disk" -ge 1500 ] || stop "Only $disk MB of disk is free. The shop needs about 1500 MB."
if [ "$mem" -ge 400 ]; then ok "$mem MB of memory and $disk MB of disk are free"; else note "Only $mem MB of memory is free. The shop needs about 150 MB, but the ERP may become slow."; fi

echo "2. The ERP's web server"
front=$(docker ps --filter publish=443 --format '{{.Names}}' | head -1)
[ -n "$front" ] || stop "No container holds the web port 443. Is the ERP running? If the web server runs outside Docker, follow \"Another web server\" in README.md."
docker exec "$front" caddy version >/dev/null 2>&1 || stop "Port 443 is held by \"$front\", which is not Caddy. Follow \"Another web server\" in README.md."
net=$(docker inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{println $k}}{{end}}' "$front" | sed '/^$/d' | head -1)
file=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}' "$front")
[ -n "$file" ] && [ -f "$file" ] || stop "Could not find the Caddyfile that \"$front\" uses."
erp=$(docker exec "$front" printenv DOMAIN 2>/dev/null || true)
ok "$front, network $net, settings in $file"
erp_was=no; if [ -n "$erp" ]; then if site "$erp"; then erp_was=yes; ok "The ERP answers at https://$erp"; else note "The ERP does not answer at https://$erp/health"; fi; fi

echo "3. The shop's web address"
ENVF=.env; [ -f .env ] || ENVF=.env.example
url=$(get SITE_URL); host=${url#https://}; host=${host%%/*}
[[ "$url" == https://* && "$host" == *.* ]] || stop "SITE_URL in $ENVF must be like https://925.ajayjewellers.in"
[ "$host" != "$erp" ] || stop "SITE_URL is the ERP's own address. The shop needs a different one."
addr() { { getent ahostsv4 "$1" || true; } | awk 'NR==1{print $1}'; }
here=$( [ -n "$erp" ] && addr "$erp" || true); there=$(addr "$host"); ready=no
if [ -z "$there" ]; then note "$host has no DNS record yet. In GoDaddy add: type A, name ${host%%.*}, value ${here:-the IP address of this server}"
elif [ -n "$here" ] && [ "$there" != "$here" ]; then note "$host leads to $there, but the ERP is at $here. Correct the A record in GoDaddy."
else ready=yes; ok "$host leads to $there"; fi

if [ "$MODE" = check ]; then echo; echo "Nothing was changed. To install: bash deploy/install.sh"; exit 0; fi

echo "4. The shop's private settings (.env)"
[ -f .env ] || cp .env.example .env
ENVF=.env; chmod 600 .env
if [ -z "$(get MANAGER_PHONES)" ]; then
  phone=${MANAGER:-}; if [ -z "$phone" ] && [ -t 0 ]; then read -rp "  Mobile number of the shop manager (10 digits, better one that is not shown on the website): " phone; fi
  [[ "$phone" =~ ^[6-9][0-9]{9}$ ]] || stop "That is not a 10-digit mobile number. Run this again, or write MANAGER_PHONES in .env."
  put MANAGER_PHONES "$phone"
fi
if [ -z "$(get MSG91_AUTHKEY)" ] && [ -z "$(get SMS_MODE)" ]; then put SMS_MODE log; note "SMS is not set up, so sign-in codes are written to the shop's log. Only for testing."; fi
put COMPOSE_FILE docker-compose.yml:docker-compose.erp.yml; put ERP_NETWORK "$net"
ok ".env is ready"

echo "5. Starting the shop (the first time takes a few minutes)"
docker compose up -d --build --wait --wait-timeout 180 || { docker compose logs --tail 30; stop "The shop did not start. The ERP was not touched."; }
timeout 30 docker exec "$front" wget -qO- -T 10 http://ajay925:8925/health >/dev/null 2>&1 || stop "The shop runs, but the ERP's web server cannot reach it. The ERP was not touched."
ok "The shop runs, and the web server can reach it"

echo "6. Connecting $host"
if [ "$ready" = no ]; then echo; echo "The shop runs, but its address is not ready. Add the A record in GoDaddy (step 3), wait a few minutes, and run this again."; exit 0; fi
w=(); [ -w "$file" ] || w=(sudo)
save() { "${w[@]}" tee "$file" >/dev/null; }                                      # writes into the same file, so the container sees it
use()  { if [ "$(docker exec "$front" cat /etc/caddy/Caddyfile | cksum)" = "$(cksum < "$file")" ]; then timeout 60 docker exec "$front" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; else docker restart "$front" >/dev/null; fi; }
if grep -qF "$host {" "$file"; then ok "The address is already in the Caddyfile"; use || true
else
  mkdir -p deploy/saved; old=deploy/saved/Caddyfile-$(date +%Y%m%d-%H%M%S); cp "$file" "$old"; new=$(mktemp)
  { cat "$old"; printf '\n# ajay925 shop: begin\n%s {\n\treverse_proxy ajay925:8925\n}\n# ajay925 shop: end\n' "$host"; } > "$new"
  if ! timeout 60 docker exec -i "$front" sh -c 'cat > /tmp/ajay925.caddy && caddy validate --config /tmp/ajay925.caddy --adapter caddyfile' < "$new" >/dev/null 2>"$new.log"; then tail -5 "$new.log" >&2; rm -f "$new" "$new.log"; stop "Caddy did not accept the new settings. Nothing was changed in the ERP."; fi
  save < "$new"; rm -f "$new" "$new.log"; good=yes; use || good=no
  if [ "$good" = yes ] && [ "$erp_was" = yes ]; then good=no; for _ in $(seq 15); do if site "$erp"; then good=yes; break; fi; sleep 2; done; fi
  if [ "$good" = no ]; then save < "$old"; use || docker restart "$front" >/dev/null; stop "The ERP did not answer after the change, so its old settings were put back."; fi
  ok "Address added. The old settings are kept in $old"
fi
[ "$erp_was" = no ] || { site "$erp" && ok "The ERP still answers at https://$erp"; }
for i in $(seq 30); do if site "$host"; then live=yes; break; fi; sleep 3; done
if [ "${live:-no}" = yes ]; then ok "The shop answers at https://$host"; else note "https://$host does not answer yet. The certificate can take a few minutes. To see why: docker logs --tail 40 $front"; fi

echo; echo "Shop:     https://$host"; echo "Manager:  https://$host/manager"
[ "$(get SMS_MODE)" != log ] || echo "Sign-in code while testing:  docker compose logs shop | grep code"
