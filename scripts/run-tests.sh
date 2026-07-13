#!/usr/bin/env sh
set -eu

export NODE_ENV=test
export LOG_LEVEL=error

target="${1:-tests}"
find "$target" -name '*.test.ts' -type f | sort | while IFS= read -r test_file; do
  bun test "$test_file" --max-concurrency 1 --dots
done
