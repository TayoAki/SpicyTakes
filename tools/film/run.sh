#!/bin/bash
# Usage: run.sh s1_phones s3_pitch ...   Each scenario gets a fresh local server and store.
cd "$(dirname "$0")"
for s in "$@"; do
  pkill -f "node index.js"; sleep 1
  rm -rf /tmp/film-store; mkdir -p /tmp/film-store
  (cd ../../server && PORT=8090 DEV_AUTH=1 STORE_FILE=/tmp/film-store/store.json nohup node index.js > /tmp/film-server.log 2>&1 &)
  sleep 2
  rm -rf /tmp/film/$s
  timeout 600 python3 $s.py http://localhost:8090 /tmp/film/$s > /tmp/film-$s.log 2>&1
  echo "$s exit $? $(tail -1 /tmp/film-$s.log)"
done
