#!/usr/bin/env bash
# InvestEasy live smoke check — run after EVERY fix or update.
# No fix ships unless this exits 0 (see QUALITY-BAR.md, "Process rule").
#
# Usage: bash tests/smoke.sh [BASE_URL]
#   BASE_URL defaults to https://investeasy-sigma.vercel.app
#   Pass a Vercel preview URL to check a deploy before it goes live.
#
# What it checks (all server-rendered homepage markers, so curl sees them):
#   1. Homepage returns HTTP 200.
#   2. Today's Buy Signals count is above 0 — guards the zone fix
#      (deriveZones in lib/data.ts). If this ever reads 0, the Signals
#      page is empty again: STOP, do not ship.
#   3. Data honesty: as-of date + "sample data, not live quotes" +
#      the ~62 daily-bar limit are all disclosed on the page.
#   4. Disclaimer ("not advice", "paper trading only") is present.
#   5. Top 20 Buy, market regime, virtual $100k paper account render.
#   6. US+Canada-only scope copy ("No Indian stocks here") is present.
#   7. The 3-step "How it works" and "Which app is which" sections render.
#
# What it does NOT check (see tests/QUALITY-BAR-checklist.md):
#   interactive flows (paper trade persisting, robo tilts summing to 100,
#   walk-forward years differing, backtest verdicts, Genie voice) — those
#   need a live browser; Genie voice quality and 390px fit need his phone.
set -u
BASE="${1:-https://investeasy-sigma.vercel.app}"
BASE="${BASE%/}"

fail=0
pass=0
check() { # check <name> <command...>
  local name="$1"; shift
  if "$@" >/dev/null 2>&1; then
    pass=$((pass + 1)); echo "PASS: $name"
  else
    fail=$((fail + 1)); echo "FAIL: $name"
  fi
}

echo "Smoke-checking $BASE"
page="$(mktemp)"
text="$(mktemp)"
trap 'rm -f "$page" "$text"' EXIT

http_code="$(curl -fsSL --max-time 30 -o "$page" -w '%{http_code}' "$BASE/" 2>/dev/null)" || http_code="000"
if [ "$http_code" = "200" ]; then
  pass=$((pass + 1)); echo "PASS: homepage HTTP 200"
else
  fail=$((fail + 1)); echo "FAIL: homepage HTTP $http_code (expected 200)"
  echo "RESULT: $pass passed, $fail failed — SMOKE RED, do not ship."
  exit 1
fi

# React leaves "<!-- -->" comment nodes between adjacent text fragments
# ("17<!-- --> buy signals…", "Data as of <!-- -->Nov 25, 2026") and
# escapes apostrophes ("Today&#x27;s signals"). Normalise a text copy so
# the markers below match what the user actually reads, not the raw HTML.
sed -e 's/<!-- -->//g' -e "s/&#x27;/'/g" -e 's/&amp;/\&/g' "$page" > "$text"

has() { grep -qF "$1" "$text"; }

check "Top 20 Buy renders" has "Top 20 Buy"
check "Today's signals section renders" has "Today's signals"
check "3-step How it works renders" has "How it works — 3 steps"
check "Which app is which renders" has "Which app is which"
check "US+Canada-only scope (no Indian stocks here)" has "No Indian stocks here"
check "Market regime renders" has "Market regime"
check "Virtual \$100k paper account renders" has "Virtual \$100k start"

# --- Data honesty (standing rule 4): all three disclosures must be present ---
check "Data as-of date disclosed (Nov 25, 2026)" has "Data as of Nov 25, 2026."
check "Sample-data disclosure present" has "Sample data, not live quotes."
check "Daily-bar limit disclosed (~62 trading days)" has "~62 trading days"

# --- Facilitator / paper-only disclaimer (standing rules 2–3) ---
check "Disclaimer present (not advice / paper trading only)" has "Signals only — not advice. Paper trading only; no live orders, ever."

# --- Signals count above 0 (guards the zone fix) ---
sig_line="$(grep -oE '[0-9]+ buy signals from the Top 500' "$text" | head -n 1)"
sig_count="$(printf '%s' "$sig_line" | grep -oE '^[0-9]+')"
if [ -n "${sig_count:-}" ] && [ "$sig_count" -gt 0 ]; then
  pass=$((pass + 1)); echo "PASS: Today's signals count is $sig_count (> 0)"
else
  fail=$((fail + 1)); echo "FAIL: Today's signals count is '${sig_count:-missing}' — Signals page is empty (zone regression?)"
fi

echo "RESULT: $pass passed, $fail failed."
if [ "$fail" -gt 0 ]; then
  echo "SMOKE RED — do not ship. See QUALITY-BAR.md."
  exit 1
fi
echo "SMOKE GREEN."
exit 0
