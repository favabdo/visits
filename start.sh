#!/usr/bin/env bash
# start.sh — يشغّل الـ API المنشور (server/publish) على السيرفر.
# بيتشغل عن طريق PM2 (ecosystem.config.cjs)، وممكن تشغّله بإيدك للتجربة.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

# تحميل متغيرات البيئة من .env (ConnectionStrings__Default, Jwt__Key, PORT ...)
if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi

export ASPNETCORE_ENVIRONMENT=Production
# SQL Server القديم على السيرفر محتاج إعدادات TLS قديمة مع OpenSSL 3
export OPENSSL_CONF="$APP_DIR/server/openssl.cnf"
export DOTNET_CLI_TELEMETRY_OPTOUT=1

DOTNET="${DOTNET_ROOT:-$HOME/.dotnet}/dotnet"
if [ ! -x "$DOTNET" ]; then
  DOTNET="$(command -v dotnet || true)"
fi
if [ -z "$DOTNET" ]; then
  echo "dotnet not found. Run ./run.sh first." >&2
  exit 1
fi

exec "$DOTNET" "$APP_DIR/server/publish/SellsVisits.Api.dll"
