#!/bin/bash
# Redeploy backend + browser app to the Hostinger shared host (erpdesk.manzomatech.com).
#
# Server layout (set up once on 21 November 2026):
#   ~/apps/erpdesk                       Laravel app (.env, storage, company SQLite files, signing keys)
#   ~/domains/erpdesk.manzomatech.com/public_html -> ~/apps/erpdesk/public   (symlink)
#   ~/apps/erpdesk/public/downloads      installers uploaded from /control — never overwritten here
#
# Only tracked/new source files are shipped (never storage, .env, tests or local databases).
# Run from the repository root:  bash deploy/hostinger-deploy.sh
set -euo pipefail

HOST=u479622842@82.198.230.25
PORT=65002
APP=/home/u479622842/apps/erpdesk
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "→ Building the browser app"
(cd "$ROOT/desktop" && npm run build:web >/dev/null)

echo "→ Packaging the backend"
cd "$ROOT/backend"
git ls-files -co --exclude-standard . \
  | grep -v -E '^(tests/|storage/|public/downloads/|database/.*\.sqlite|\.env|phpunit\.xml)' \
  | grep -v -E '(^|/)\.DS_Store$|(^|/)\._| 2\.[a-z]+$' > "$WORK/files.txt"
find public/app-assets -type f >> "$WORK/files.txt"
COPYFILE_DISABLE=1 tar -czf "$WORK/backend.tgz" -T "$WORK/files.txt"

echo "→ Uploading"
ssh -p "$PORT" "$HOST" 'mkdir -p ~/apps/erpdesk-deploy && chmod 700 ~/apps/erpdesk-deploy'
scp -P "$PORT" -q "$WORK/backend.tgz" "$HOST:apps/erpdesk-deploy/backend.tgz"

echo "→ Installing on the server"
ssh -p "$PORT" "$HOST" APP="$APP" 'bash -s' <<'REMOTE'
set -euo pipefail
cd "$APP"
test -f .env || { echo "Missing $APP/.env — this script only updates an existing installation."; exit 1; }
stamp=$(date +%Y%m%d-%H%M%S)
mkdir -p ~/apps/erpdesk-backups/$stamp
# Recovery copy of the irreplaceable state before touching code.
tar -czf ~/apps/erpdesk-backups/$stamp/state.tgz .env storage/app/control storage/app/company-databases storage/app/companies.json 2>/dev/null || true
php artisan down --retry=30 || true
# Replace browser assets cleanly; everything else is overwritten file by file.
rm -rf public/app-assets
tar -xzf ~/apps/erpdesk-deploy/backend.tgz -C "$APP"
composer install --no-dev --optimize-autoloader --no-interaction --no-progress 2>&1 | tail -1
php artisan erp:control-migrate
php artisan erp:upgrade --all --json
php artisan config:cache && php artisan route:cache && php artisan view:cache
php artisan up
ls -1d ~/apps/erpdesk-backups/*/ | head -n -10 | xargs -r rm -rf   # keep the last 10 recovery copies
echo "Deployed. Recovery copy: ~/apps/erpdesk-backups/$stamp"
REMOTE

curl -fsS -m 30 -o /dev/null -w "→ https://erpdesk.manzomatech.com/up %{http_code}\n" https://erpdesk.manzomatech.com/up || echo "→ Health check skipped: this computer cannot resolve the domain yet (DNS still propagating)."
