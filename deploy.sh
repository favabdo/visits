#!/usr/bin/env bash
# deploy.sh — سحب آخر تحديثات من GitHub ثم إعادة البناء والتشغيل.
# الاستخدام على السيرفر:  ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

git pull --ff-only
exec ./run.sh
