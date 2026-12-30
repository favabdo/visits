#!/usr/bin/env bash
# auto-deploy.sh — يتابع GitHub ويعمل rebuild تلقائي على السيرفر.
#
# كل دقيقتين (عن طريق cron):
#   1. يجيب آخر كوميت من origin/main.
#   2. لو اتغير عن اللي شغال: يعمل reset + ./run.sh، ثم يتأكد من /api/health.
#   3. لو البناء أو الـ health فشل: يرجع لآخر كوميت كان شغال (last-good) ويعيد build له.
#   4. الكوميت الفاشل يتسجل في .deploy-last-bad عشان ميحاولش تاني معاه، ولما يجي كوميت
#      جديد يجرب تاني.
#
# التنصيب مرة واحدة كـ root:
#   chmod +x auto-deploy.sh && ./auto-deploy.sh --install
#
# ملفات الحالة واللوج:
#   logs/auto-deploy.log   سجل كل المحاولات
#   .deploy-last-good      آخر كوميت شغال
#   .deploy-last-bad       آخر كوميت فشل (اتجاهل لحد ما يجي غيره)

set -uo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR" || exit 1

# المجلد ملك niletechno و cron شغال root؛ لازم نستثنيه من فحص الملكية.
git config --global --add safe.directory "$APP_DIR" >/dev/null 2>&1 || true

# cron مابيحمّلش PATH بتاع الشل؛ نضيف أماكن الأدوات المعتادة.
export PATH="$HOME/.dotnet:$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
[ -d "$HOME/.dotnet" ] && export DOTNET_ROOT="$HOME/.dotnet"

# cron مابيقراش .bashrc، فلو node زي ما هو متثبت بـ nvm أو pm2 في مكان تاني
# لازم نضيفهم للـ PATH يدويًا عشان run.sh يلاقيهم.
for d in "$HOME"/.nvm/versions/node/*/bin /home/niletechno/.nvm/versions/node/*/bin /usr/local/nvm/versions/node/*/bin /opt/node*/bin "$HOME"/.local/share/pnpm /usr/local/node*/bin; do
  [ -d "$d" ] && PATH="$d:$PATH"
done
export PATH
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
[ -z "${PM2_HOME:-}" ] && export PM2_HOME="$HOME/.pm2"

BRANCH="main"
REMOTE="origin"
LOG_DIR="$APP_DIR/logs"
LOG_FILE="$LOG_DIR/auto-deploy.log"
STATE_GOOD="$APP_DIR/.deploy-last-good"
STATE_BAD="$APP_DIR/.deploy-last-bad"
LOCK_FILE="$APP_DIR/.auto-deploy.lock"

mkdir -p "$LOG_DIR"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

app_port() {
  local port
  port="$(grep -E '^PORT=' "$APP_DIR/.env" 2>/dev/null | tail -n1 | cut -d '=' -f2- | tr -d '\r')"
  echo "${port:-5080}"
}

health_ok() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 \
    "http://127.0.0.1:$(app_port)/api/health" 2>/dev/null || echo 000)"
  [ "$code" = "200" ]
}

# يبني ويعيد تشغيل كوميت معين، ويرجع 0 بس لو البناء والتشغيل والـ health نجحوا.
deploy_commit() {
  local sha="$1"
  git reset --hard "$sha" >>"$LOG_FILE" 2>&1 || return 1
  ./run.sh >>"$LOG_FILE" 2>&1 || return 1
  health_ok || return 1
  return 0
}

install_cron() {
  local script="$APP_DIR/auto-deploy.sh"
  local line="*/2 * * * * /bin/bash \"$script\" >> \"$LOG_FILE\" 2>&1"
  if ! command -v crontab >/dev/null 2>&1; then
    log "ERROR: crontab command not found. Install cron, or add this line manually:"
    echo "  $line"
    return 1
  fi
  local rest
  rest="$(crontab -l 2>/dev/null | grep -v 'auto-deploy.sh' || true)"
  { [ -n "$rest" ] && printf '%s\n' "$rest"; printf '%s\n' "$line"; } | crontab - || {
    log "ERROR: could not write crontab"
    return 1
  }
  log "Cron installed (every 2 minutes): $line"
  if command -v systemctl >/dev/null 2>&1; then
    systemctl is-active --quiet cron 2>/dev/null \
      || systemctl is-active --quiet crond 2>/dev/null \
      || log "WARNING: cron service does not look active. Check: systemctl status cron"
  fi
  return 0
}

if [ "${1:-}" = "--install" ]; then
  if [ "$(id -u)" -ne 0 ]; then
    log "ERROR: run --install as root (it writes root's crontab and run.sh needs root)."
    exit 1
  fi
  chmod +x "$APP_DIR/start.sh" "$APP_DIR/deploy.sh" "$APP_DIR/run.sh" "$APP_DIR/auto-deploy.sh" 2>/dev/null || true
  install_cron || exit 1
  # من أول تشغيل: نسجل الكوميت الحالي كآخر نسخة شغالة لو التطبيق سليم.
  if [ ! -f "$STATE_GOOD" ] && health_ok; then
    git rev-parse HEAD >"$STATE_GOOD"
    log "Recorded current HEAD $(git rev-parse --short HEAD) as last-good."
  fi
  log "Installed. Log: $LOG_FILE"
  # نكمل عادي عشان لو فيه كوميت جديد يتسحب دلوقتي.
fi

# قفل بسيط عشان تشغيلتين مايشتغلوش في نفس الوقت (البناء ممكن ياخد دقايق).
if command -v flock >/dev/null 2>&1; then
  exec 9>"$LOCK_FILE"
  flock -n 9 || exit 0
else
  LOCK_DIR="$LOCK_FILE.d"
  mkdir "$LOCK_DIR" 2>/dev/null || exit 0
  trap 'rmdir "$LOCK_DIR" 2>/dev/null' EXIT
fi

if ! git fetch --quiet "$REMOTE" "$BRANCH" >>"$LOG_FILE" 2>&1; then
  # الشبكة وقعت؛ نجرب تاني في الدورة الجاية.
  exit 0
fi

REMOTE_SHA="$(git rev-parse "$REMOTE/$BRANCH" 2>/dev/null || true)"
[ -n "$REMOTE_SHA" ] || exit 0

HEAD_SHA="$(git rev-parse HEAD)"
GOOD_SHA="$(cat "$STATE_GOOD" 2>/dev/null || true)"
BAD_SHA="$(cat "$STATE_BAD" 2>/dev/null || true)"

# أول مرة بدون ملف last-good: لو التطبيق شغال سليم نخلي الحالي هو last-good.
if [ -z "$GOOD_SHA" ]; then
  if health_ok; then
    GOOD_SHA="$HEAD_SHA"
    echo "$GOOD_SHA" >"$STATE_GOOD"
  fi
fi

# الكوميت اللي على GitHub هو نفسه الفاشل قبل كده: منتجاهلوش، بس نتأكد إن اللي شغال هو last-good.
if [ -n "$BAD_SHA" ] && [ "$REMOTE_SHA" = "$BAD_SHA" ]; then
  if [ -n "$GOOD_SHA" ] && { [ "$HEAD_SHA" != "$GOOD_SHA" ] || ! health_ok; }; then
    log "Remote is known-bad ${REMOTE_SHA:0:7}; restoring last-good ${GOOD_SHA:0:7}."
    if deploy_commit "$GOOD_SHA"; then
      log "Restore OK: ${GOOD_SHA:0:7} is running again."
    else
      log "CRITICAL: could not restore last-good ${GOOD_SHA:0:7}. Check $LOG_FILE"
    fi
  fi
  exit 0
fi

# مفيش كوميت جديد.
if [ "$REMOTE_SHA" = "$HEAD_SHA" ]; then
  # بس لو التطبيق مش شغال، نحاول نصّحه بالرجوع لآخر نسخة سليمة.
  if ! health_ok && [ -n "$GOOD_SHA" ] && [ "$GOOD_SHA" != "$HEAD_SHA" ]; then
    log "App unhealthy on ${HEAD_SHA:0:7}; rolling back to last-good ${GOOD_SHA:0:7}."
    deploy_commit "$GOOD_SHA" && echo "$GOOD_SHA" >"$STATE_GOOD" \
      || log "CRITICAL: rollback to ${GOOD_SHA:0:7} failed."
  fi
  exit 0
fi

# فيه كوميت جديد.
log "New commit on ${REMOTE}/${BRANCH}: ${REMOTE_SHA:0:7} (running ${HEAD_SHA:0:7}). Deploying..."
if deploy_commit "$REMOTE_SHA"; then
  echo "$REMOTE_SHA" >"$STATE_GOOD"
  rm -f "$STATE_BAD"
  log "Deploy OK: ${REMOTE_SHA:0:7} is live."
  exit 0
fi

log "Deploy FAILED for ${REMOTE_SHA:0:7}. Rolling back..."
echo "$REMOTE_SHA" >"$STATE_BAD"
ROLLBACK_SHA="$GOOD_SHA"
[ -n "$ROLLBACK_SHA" ] || ROLLBACK_SHA="$HEAD_SHA"
if deploy_commit "$ROLLBACK_SHA"; then
  echo "$ROLLBACK_SHA" >"$STATE_GOOD"
  log "Rolled back OK: ${ROLLBACK_SHA:0:7} is live again. Bad commit ${REMOTE_SHA:0:7} will be skipped until a newer commit arrives."
else
  log "CRITICAL: rollback to ${ROLLBACK_SHA:0:7} also failed. App may be down. Check $LOG_FILE"
fi
exit 0
