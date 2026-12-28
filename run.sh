#!/usr/bin/env bash
# run.sh — أمر واحد لتنصيب/تحديث Nile Track (visits) على سيرفر niletechno.com.
#
#   chmod +x run.sh deploy.sh start.sh
#   ./run.sh
#
# ما يفعله بالترتيب:
#   1. يتأكد من node/npm/git، وينصّب .NET SDK 10 في $HOME/.dotnet لو مش موجود
#   2. يتأكد من ملف .env في جذر المشروع (ConnectionStrings__Default, Jwt__Key)
#   3. يبني React بـ VITE_BASE_PATH=/visits/ وينسخ dist إلى server/wwwroot
#   4. يعمل dotnet publish إلى server/publish
#   5. يشغّل/يعيد تحميل process اسمه "visits" على PM2 (يعمل autorestart)
#   6. يسجّل PM2 عشان يقوم مع إعادة تشغيل السيرفر
#   7. لو شغال root: ينسخ إعداد الـ reverse proxy (Nginx أو Apache) جاهز للـ include
#   8. يعمل health check على http://127.0.0.1:$PORT/api/health
#
# آمن يتشغل أي عدد من المرات (بعد git pull مثلًا).

set -uo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

PUBLIC_SUBPATH="/visits"
DEFAULT_PORT="5080"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

STEP=0
step() {
  STEP=$((STEP + 1))
  echo -e "\n${BLUE}[$STEP] $*${NC}"
}
ok() { echo -e "${GREEN}✓${NC} $*"; }
warn() { echo -e "${YELLOW}⚠${NC} $*"; }
fail() {
  echo -e "\n${RED}✗ FAILED:${NC} $*" >&2
  exit 1
}

# ---------------------------------------------------------------------------
step "Checking required tools"
# ---------------------------------------------------------------------------
command -v node >/dev/null 2>&1 || fail "node is not installed. Install Node.js >= 18 first."
command -v npm >/dev/null 2>&1 || fail "npm is not installed."
command -v git >/dev/null 2>&1 || fail "git is not installed."
command -v curl >/dev/null 2>&1 || fail "curl is not installed."

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 18 ]; then
  fail "Node.js >= 18 is required (found: $(node -v))."
fi
ok "node $(node -v), npm $(npm -v)"

if ! command -v pm2 >/dev/null 2>&1; then
  warn "pm2 not found — installing it globally (npm install -g pm2)"
  npm install -g pm2 || fail "Could not install pm2 globally (try sudo, or install it manually)."
fi
ok "pm2 $(pm2 -v)"

# ---------------------------------------------------------------------------
step "Checking .NET SDK 10"
# ---------------------------------------------------------------------------
export DOTNET_ROOT="${DOTNET_ROOT:-$HOME/.dotnet}"
DOTNET="$DOTNET_ROOT/dotnet"
if [ ! -x "$DOTNET" ] && command -v dotnet >/dev/null 2>&1; then
  DOTNET="$(command -v dotnet)"
fi

has_dotnet10() {
  [ -x "$DOTNET" ] && "$DOTNET" --list-sdks 2>/dev/null | grep -qE '^10\.'
}

if ! has_dotnet10; then
  warn ".NET SDK 10 not found — installing it into $DOTNET_ROOT (about 200 MB, one time)"
  curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh || fail "Could not download dotnet-install.sh"
  bash /tmp/dotnet-install.sh --channel 10.0 --install-dir "$DOTNET_ROOT" || fail "dotnet install failed"
  rm -f /tmp/dotnet-install.sh
  DOTNET="$DOTNET_ROOT/dotnet"
  has_dotnet10 || fail ".NET SDK 10 still not found after install."
fi
export PATH="$DOTNET_ROOT:$PATH"
ok "dotnet $("$DOTNET" --version)"

# ---------------------------------------------------------------------------
step "Checking .env"
# ---------------------------------------------------------------------------
ENV_FILE="$APP_DIR/.env"
if [ ! -f "$ENV_FILE" ]; then
  cp "$APP_DIR/.env.example" "$ENV_FILE" 2>/dev/null || true
  echo
  echo "   Created .env from .env.example. Fill in at least:"
  echo "     ConnectionStrings__Default=Server=...;Database=...;User Id=...;Password=...;Encrypt=False;TrustServerCertificate=True;"
  echo "     Jwt__Key=<random string at least 32 chars>"
  echo "     PORT=${DEFAULT_PORT}"
  fail ".env needs to be filled in before continuing. Re-run ./run.sh once it's ready."
fi

env_val() {
  local key="$1"
  grep -E "^${key}=" "$ENV_FILE" | tail -n1 | cut -d '=' -f2-
}

MISSING=()
for key in ConnectionStrings__Default Jwt__Key; do
  [ -z "$(env_val "$key")" ] && MISSING+=("$key")
done
if [ "${#MISSING[@]}" -gt 0 ]; then
  echo "   Missing in .env: ${MISSING[*]}"
  fail "Fill in the missing variables in .env, then re-run ./run.sh."
fi

APP_PORT="$(env_val PORT)"
APP_PORT="${APP_PORT:-$DEFAULT_PORT}"
if ! grep -q '^PORT=' "$ENV_FILE"; then
  echo "PORT=${APP_PORT}" >> "$ENV_FILE"
fi
ok ".env looks valid (PORT=${APP_PORT})"

# ---------------------------------------------------------------------------
step "Installing client dependencies"
# ---------------------------------------------------------------------------
(
  cd "$APP_DIR/client" || exit 1
  if [ -f package-lock.json ]; then
    npm ci --no-audit --no-fund || npm install --no-audit --no-fund
  else
    npm install --no-audit --no-fund
  fi
) || fail "client dependency install failed."
ok "client dependencies installed"

# ---------------------------------------------------------------------------
step "Building client (React/Vite) for ${PUBLIC_SUBPATH}/"
# ---------------------------------------------------------------------------
(
  cd "$APP_DIR/client" || exit 1
  rm -rf dist
  VITE_BASE_PATH="${PUBLIC_SUBPATH}/" npm run build
) || fail "client build failed."

[ -f "$APP_DIR/client/dist/index.html" ] || fail "client/dist/index.html is missing after build."
rm -rf "$APP_DIR/server/wwwroot"
cp -r "$APP_DIR/client/dist" "$APP_DIR/server/wwwroot"
ok "client built and copied to server/wwwroot"

# ---------------------------------------------------------------------------
step "Publishing .NET API"
# ---------------------------------------------------------------------------
"$DOTNET" publish "$APP_DIR/server/SellsVisits.Api.csproj" -c Release -o "$APP_DIR/server/publish" --nologo \
  || fail "dotnet publish failed."

[ -f "$APP_DIR/server/publish/SellsVisits.Api.dll" ] || fail "server/publish/SellsVisits.Api.dll is missing."
[ -f "$APP_DIR/server/publish/wwwroot/index.html" ] || fail "server/publish/wwwroot/index.html is missing (client was not packed)."
ok "API published to server/publish"

# ---------------------------------------------------------------------------
step "Starting/reloading the app under PM2"
# ---------------------------------------------------------------------------
mkdir -p "$APP_DIR/logs"
chmod +x "$APP_DIR/start.sh" "$APP_DIR/deploy.sh" 2>/dev/null || true

if pm2 describe visits >/dev/null 2>&1; then
  pm2 reload "$APP_DIR/ecosystem.config.cjs" --update-env || fail "pm2 reload failed. See logs/visits-error.log."
  ok "visits reloaded"
else
  pm2 start "$APP_DIR/ecosystem.config.cjs" || fail "pm2 start failed. See logs/visits-error.log."
  ok "visits started"
fi

pm2 save || warn "pm2 save failed — the process list may not survive a reboot until this succeeds."

# ---------------------------------------------------------------------------
step "Registering PM2 to start on server reboot"
# ---------------------------------------------------------------------------
if [ "$(id -u)" -eq 0 ]; then
  STARTUP_CMD="$(pm2 startup systemd -u "${SUDO_USER:-root}" --hp "${HOME}" 2>&1 | grep -E '^sudo ' || true)"
  if [ -n "$STARTUP_CMD" ]; then
    eval "$STARTUP_CMD" && ok "pm2 startup registered (systemd)" || warn "pm2 startup command failed — run it manually: $STARTUP_CMD"
  else
    warn "pm2 startup did not return a command (it may already be registered) — verify with: pm2 startup"
  fi
else
  warn "Not running as root — skipping automatic 'pm2 startup' registration."
  echo "   To survive a reboot, run once as root:"
  echo "     sudo env PATH=\$PATH:$(dirname "$(command -v node)") pm2 startup systemd -u $(whoami) --hp $HOME"
  echo "     pm2 save"
fi

# ---------------------------------------------------------------------------
step "Reverse proxy (Apache/Nginx) for ${PUBLIC_SUBPATH}"
# ---------------------------------------------------------------------------
if [ "$(id -u)" -eq 0 ]; then
  INSTALLED_PROXY=0

  if command -v nginx >/dev/null 2>&1 && [ -d /etc/nginx ]; then
    DEST="/etc/nginx/snippets/visits-locations.conf"
    mkdir -p /etc/nginx/snippets
    if cp "$APP_DIR/server/deploy/nginx-visits.conf" "$DEST"; then
      ok "Copied Nginx config to $DEST"
    else
      warn "Could not copy Nginx config from server/deploy/nginx-visits.conf"
    fi
    echo "   Add this line inside your existing niletechno.com server{} block if it isn't there yet:"
    echo "     include $DEST;"
    echo "   Then: nginx -t && systemctl reload nginx"
    INSTALLED_PROXY=1
  fi

  if command -v apachectl >/dev/null 2>&1 || command -v apache2ctl >/dev/null 2>&1; then
    APACHE_CONF_DIR="/etc/apache2/conf-available"
    [ -d "$APACHE_CONF_DIR" ] || APACHE_CONF_DIR="/etc/httpd/conf.d"
    if [ -d "$APACHE_CONF_DIR" ]; then
      DEST="$APACHE_CONF_DIR/visits.conf"
      if cp "$APP_DIR/server/deploy/apache-visits.conf" "$DEST"; then
        ok "Copied Apache config to $DEST"
      else
        warn "Could not copy Apache config from server/deploy/apache-visits.conf"
      fi
      echo "   Enable it once:  a2enconf visits   (or add: Include $DEST inside the niletechno.com <VirtualHost>)"
      echo "   Then: apachectl configtest && systemctl reload apache2"
      INSTALLED_PROXY=1
    fi
  fi

  if [ "$INSTALLED_PROXY" -eq 0 ]; then
    warn "Neither Nginx nor Apache detected — copy server/deploy/nginx-visits.conf or server/deploy/apache-visits.conf manually."
  fi
else
  warn "Not running as root — skipping reverse-proxy snippet install."
  echo "   Copy server/deploy/nginx-visits.conf or server/deploy/apache-visits.conf into your web server config (as root)."
fi

# ---------------------------------------------------------------------------
step "Health check"
# ---------------------------------------------------------------------------
HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health"
HEALTHY=0
for i in $(seq 1 25); do
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 "$HEALTH_URL" 2>/dev/null || echo "000")
  if [ "$STATUS" = "200" ]; then
    HEALTHY=1
    break
  fi
  sleep 2
done

if [ "$HEALTHY" -ne 1 ]; then
  echo
  tail -n 40 "$APP_DIR/logs/visits-error.log" 2>/dev/null || true
  pm2 logs visits --lines 40 --nostream 2>/dev/null || true
  fail "App did not return 200 on $HEALTH_URL. Check logs above (also logs/visits-error.log). A common cause is a wrong DB connection string or SQL login."
fi
ok "App is healthy: $HEALTH_URL returned 200"

echo -e "\n${GREEN}=========================================================${NC}"
echo -e "${GREEN} Nile Track (visits) is up.${NC}"
echo -e "${GREEN} Local:  $HEALTH_URL${NC}"
echo -e "${GREEN} Public: https://niletechno.com${PUBLIC_SUBPATH}/${NC}"
echo -e "${GREEN}=========================================================${NC}\n"
