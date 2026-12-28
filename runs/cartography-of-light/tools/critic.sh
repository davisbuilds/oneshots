#!/bin/sh
set -eu
round="$1"
here="$(cd "$(dirname "$0")/.." && pwd)"
room="$(mktemp -d)"
trap 'rm -rf "$room"' EXIT
cp -R "$here/output/critique/$round/." "$room/"
cd "$room"
claude -p --model claude-opus-5-6 --effort high --restricted --strict-mcp-config --tools Read --no-session-persistence --output-format json \
  < "$here/process/critique/$round-prompt.md" > "$here/output/critique/$round.json"
node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
const last = Array.isArray(r) ? r.filter((x) => x.type === "result").pop() : r;
require("fs").writeFileSync(process.argv[2], last.result.trim() + "\n");
console.log(JSON.stringify({ models: Object.keys(last.modelUsage ?? {}), turns: last.num_turns, seconds: Math.round((last.duration_ms ?? 0) / 1000), error: last.is_error }));
' "$here/output/critique/$round.json" "$here/process/critique/$round-response.md"
