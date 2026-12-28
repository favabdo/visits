#!/usr/bin/env bash
# start.sh — يشغّل الـ API المنشور (server/publish) على السيرفر.
# بيتشغل عن طريق PM2 (ecosystem.config.cjs)، وممكن تشغّله بإيدك للتجربة.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

# تحميل متغيرات البيئة من .env (ConnectionStrings__Default, Jwt__Key, PORT ...)
# قراءة سطر بسطر بدون source: القيم فيها ; ومسافات (connection string) وكانت بتتكسر.
if [ -f .env ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in ''|\#*) continue ;; esac
    key="${line%%=*}"
    [ "$key" = "$line" ] && continue
    val="${line#*=}"
    case "$val" in
      \"*\") val="${val#\"}"; val="${val%\"}" ;;
      \'*\') val="${val#\'}"; val="${val%\'}" ;;
    esac
    export "$key=$val"
  done < .env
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
