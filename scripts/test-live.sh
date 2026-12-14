#!/usr/bin/env bash
# 本物と同じ環境（wrangler dev：workerd と Durable Object）で通しテストを動かす。
# 使い方: npm run test:live
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=8787
if [ -f .dev.vars ]; then cp .dev.vars .dev.vars.bak; fi
printf 'ADMIN_KEY=testkey\n' > .dev.vars   # テスト用の管理キー（本番のキーとは別）
cleanup() { pkill -f "wrangler dev --port $PORT" || true; rm -f .dev.vars; if [ -f .dev.vars.bak ]; then mv .dev.vars.bak .dev.vars; fi; }
trap cleanup EXIT
for t in tests/live.test.mts tests/live-room.test.mts; do
  rm -rf .wrangler/state   # テストごとにまっさらな保存領域から始める
  npx wrangler dev --port $PORT --test-scheduled > /tmp/wrangler-dev.log 2>&1 &
  for i in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep 1; done
  echo "== $t"; npx tsx "$t" "http://127.0.0.1:$PORT" | grep -E "^(NG|全)"
  pkill -f "wrangler dev --port $PORT" || true; sleep 2
done
