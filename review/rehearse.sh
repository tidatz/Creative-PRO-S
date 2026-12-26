#!/bin/sh
# Run only against PGlite in memory. No database URL needed.
set -eu
src=".rehearse-$$.mjs"
trap 'rm -f "$src"' EXIT
for test in test.mjs chat.test.mjs; do
  sed '/^const chat=async/i await db.exec(readFileSync("review/rpc-baseline.txt","utf8"));' "$test" > "$src"
  if [ "$test" = test.mjs ]; then
    sed '/^const as =/i await db.exec(readFileSync("chat.sql","utf8")); await db.exec(readFileSync("review/rpc-baseline.txt","utf8"));' "$test" > "$src"
  fi
  DE_REHEARSE=1 node "$src"
done
