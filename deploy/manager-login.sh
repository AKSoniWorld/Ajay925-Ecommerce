#!/usr/bin/env bash
# Makes a user ID and a password for the shop manager. They are used instead of the SMS code.
#
#   bash deploy/manager-login.sh          user ID "admin" with a new password. The old password stops working.
#   bash deploy/manager-login.sh anil     another user ID
#   bash deploy/manager-login.sh off      back to the SMS code
#
# The password is made here on the server and kept only in .env, never on GitHub.
set -euo pipefail
cd "$(dirname "$0")/.."
stop() { echo "  STOP  $*" >&2; exit 1; }
[ -f .env ] || stop "There is no .env here. Run bash deploy/install.sh first."
[ -r .env ] && [ -w .env ] || stop "This user may not change .env. Run: sudo bash deploy/manager-login.sh"
docker info >/dev/null 2>&1 || stop "Docker does not answer this user. Run: sudo bash deploy/manager-login.sh"
user=${1:-admin}; [[ "$user" =~ ^[A-Za-z0-9._-]{3,30}$ ]] || stop "Use 3 to 30 letters or digits for the user ID."
put() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else [ -z "$(tail -c1 .env)" ] || echo >> .env; printf '%s=%s\n' "$1" "$2" >> .env; fi; }

if [ "$user" = off ]; then
  grep -q '^MANAGER_PHONES=[6-9]' .env || stop "First write the manager's number in .env: MANAGER_PHONES="
  pass=; put MANAGER_PASSWORD ""
else
  pass=$(head -c 600 /dev/urandom | LC_ALL=C tr -dc 'a-hjkmnp-z2-9' | cut -c1-12); [ ${#pass} = 12 ] || stop "Could not make a password. Please run this again."
  pass="${pass:0:4}-${pass:4:4}-${pass:8:4}"; put MANAGER_USER "$user"; put MANAGER_PASSWORD "$pass"
fi
chmod 600 .env
echo "Restarting the shop"
docker compose up -d --build --wait --wait-timeout 180 >/dev/null 2>&1 || { docker compose logs --tail 20 shop; stop "The shop did not start."; }
url=$(sed -n 's/^SITE_URL=//p' .env | tail -1)
if [ -z "$pass" ]; then echo "  OK    The manager signs in with an SMS code again."; exit 0; fi
docker compose exec -T shop node -e "fetch('http://127.0.0.1:8925/api/manager',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:process.env.MANAGER_USER,password:process.env.MANAGER_PASSWORD})}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" || stop "The shop runs, but the new login was refused. Is the shop's code up to date? Run: git pull"
echo "  OK    The new login works"
echo
echo "Manager:   $url/manager"
echo "User ID:   $user"
echo "Password:  $pass"
echo
echo "Write the password down now, and do not send it to anyone. Lost it? Run this again for a new one."
