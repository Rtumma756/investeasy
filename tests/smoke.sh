#!/usr/bin/env bash
# InvestEasy live smoke check — run after EVERY fix or update.
# No fix ships unless this exits 0 (see QUALITY-BAR.md, "Process rule").
#
# Usage: bash tests/smoke.sh [BASE_URL]
#   BASE_URL defaults to https://investeasy-sigma.vercel.app
#   Pass a Vercel preview URL to check a deploy before it goes live.
#
# What it checks (all server-rendered markers, so curl sees them):
#   HERO at / (front door since Dec 6, 2026):
#   1. Homepage returns HTTP 200.
#   2. Hero renders: headline, "Launch app" CTA linking to /app, free
#      note, 3-step How it works, disclaimer, data-as-of + sample
#      disclosure.
#   APP at /app (the app itself, moved from / Dec 6, 2026):
#   3. /app returns HTTP 200.
#   4. Sample Signals count is above 0 — guards the zone fix (labels
#      scrubbed to stale-sample/never-advice in the Dec 22 audit reconcile)
#      (deriveZones in lib/data.ts). If this ever reads 0, the Signals
#      page is empty again: STOP, do not ship.
#   5. Data honesty: as-of date + "sample data, not live quotes" +
#      the ~62 daily-bar limit are all disclosed on the page.
#   6. Disclaimer ("not advice", "paper trading only") is present.
#   7. Top 20 Sample Screen, market regime, virtual $100k paper account render.
#   8. US+Canada-only scope copy ("No Indian stocks here") is present.
#   9. The 3-step "How it works" and "Which app is which" sections render.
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
app_page="$(mktemp)"
app_text="$(mktemp)"
trap 'rm -f "$page" "$text" "$app_page" "$app_text"' EXIT

http_code="$(curl -fsSL --max-time 30 -o "$page" -w '%{http_code}' "$BASE/" 2>/dev/null)" || http_code="000"
if [ "$http_code" = "200" ]; then
  pass=$((pass + 1)); echo "PASS: homepage HTTP 200"
else
  fail=$((fail + 1)); echo "FAIL: homepage HTTP $http_code (expected 200)"
  echo "RESULT: $pass passed, $fail failed — SMOKE RED, do not ship."
  exit 1
fi

# The app itself lives at /app since the Dec 6, 2026 landing move — the
# homepage is the hero now, so the app markers are checked there.
app_code="$(curl -fsSL --max-time 30 -o "$app_page" -w '%{http_code}' "$BASE/app/" 2>/dev/null)" || app_code="000"
if [ "$app_code" = "200" ]; then
  pass=$((pass + 1)); echo "PASS: /app HTTP 200"
else
  fail=$((fail + 1)); echo "FAIL: /app HTTP $app_code (expected 200)"
  echo "RESULT: $pass passed, $fail failed — SMOKE RED, do not ship."
  exit 1
fi

# React leaves "<!-- -->" comment nodes between adjacent text fragments
# ("17<!-- --> buy signals…", "Data as of <!-- -->Nov 25, 2026") and
# escapes apostrophes ("Today&#x27;s signals"). Normalise a text copy so
# the markers below match what the user actually reads, not the raw HTML.
sed -e 's/<!-- -->//g' -e "s/&#x27;/'/g" -e 's/&amp;/\&/g' "$page" > "$text"
sed -e 's/<!-- -->//g' -e "s/&#x27;/'/g" -e 's/&amp;/\&/g' "$app_page" > "$app_text"

has() { grep -qF "$1" "$text"; }
app_has() { grep -qF "$1" "$app_text"; }

# --- Hero (front door at /) ---
check "Hero headline renders" has "US & Canada stocks, ranked."
check "Hero CTA 'Launch app' renders" has "Launch app"
check "Hero CTA links to /app" grep -q 'href="/app"' "$page"
check "Hero free note renders" has "Free — no account, no card, no paywall."
check "Hero 3-step How it works renders" has "How it works — 3 steps"
check "Hero disclaimer present" has "Signals only — never advice. Paper trading only; no live orders, ever."
check "Hero stale-sample as-of disclosed (Nov 25, 2026)" has "Stale sample data as of Nov 25, 2026"
check "Hero sample-data disclosure present" has "not live quotes"

# --- App markers (checked on /app) ---
check "Top 20 Sample Screen renders" app_has "Top 20 Sample Screen"
check "Sample signals section renders" app_has "Sample signals (Nov 25)"
check "3-step How it works renders" app_has "How it works — 3 steps"
check "Which app is which renders" app_has "Which app is which"
check "US+Canada-only scope (no Indian stocks here)" app_has "No Indian stocks here"
check "Market regime renders" app_has "Market regime"
check "Virtual \$100k paper account renders" app_has "Virtual \$100k start"

# --- Data honesty (standing rule 4): all three disclosures must be present ---
check "Stale-sample as-of disclosed (Nov 25, 2026)" app_has "Stale sample data as of Nov 25, 2026"
check "Sample-data disclosure present" app_has "not live quotes"
check "Daily-bar limit disclosed (~62 trading days)" app_has "~62 trading days"

# --- Dec 6 tiny-fix round: money figures + as-of spacing must not regress ---
# A $ figure with exactly one decimal digit ("$322.3", "$151.2") is a
# formatting bug — every money figure renders with exactly 2 decimals.
# Checked on both pages: the hero carries prices in its Top-3 preview,
# the app carries every $ call site.
if grep -qE '\$[0-9][0-9,]*\.[0-9]([^0-9]|$)' "$text" "$app_text"; then
  fail=$((fail + 1)); echo "FAIL: 1-decimal dollar figure: $(grep -hoE '\$[0-9][0-9,]*\.[0-9]([^0-9]|$)' "$text" "$app_text" | head -n 3 | tr '\n' ' ')"
else
  pass=$((pass + 1)); echo "PASS: No 1-decimal dollar figure on the hero or /app"
fi
# The as-of date must keep its space ("as ofNov" is the run-together form).
if grep -q "as ofNov" "$text" "$app_text"; then
  fail=$((fail + 1)); echo "FAIL: run-together date 'as ofNov'"
else
  pass=$((pass + 1)); echo "PASS: No run-together 'as ofNov' date"
fi
# Source guard: the as-of date must render as one template-literal
# expression, never as bare JSX text ("Data as of {DATA_AS_OF}") — the
# trailing space in bare JSX text is separated from the date by React's
# <!-- --> marker and text extraction can drop it ("as ofNov"). The app
# lives in components/InvestEasyApp.tsx since the Dec 6 landing move;
# the landing page renders its own as-of the same way. Skipped when run
# away from the repo checkout.
if [ -f components/InvestEasyApp.tsx ]; then
  if grep -q 'as of {DATA_AS_OF}' components/InvestEasyApp.tsx app/page.tsx; then
    fail=$((fail + 1)); echo "FAIL: bare JSX 'as of {DATA_AS_OF}' — render it as one template literal"
  else
    pass=$((pass + 1)); echo "PASS: as-of date renders as one expression in source"
  fi
fi

# --- Facilitator / paper-only disclaimer (standing rules 2–3) ---
check "Disclaimer present (not advice / paper trading only)" app_has "Signals only — not advice. Paper trading only; no live orders, ever."

# --- Signals count above 0 (guards the zone fix) ---
sig_line="$(grep -oE '[0-9]+ sample setups from the Top 500' "$app_text" | head -n 1)"
sig_count="$(printf '%s' "$sig_line" | grep -oE '^[0-9]+')"
if [ -n "${sig_count:-}" ] && [ "$sig_count" -gt 0 ]; then
  pass=$((pass + 1)); echo "PASS: Sample signals count is $sig_count (> 0)"
else
  fail=$((fail + 1)); echo "FAIL: Sample signals count is '${sig_count:-missing}' — Signals page is empty (zone regression?)"
fi

echo "RESULT: $pass passed, $fail failed."
if [ "$fail" -gt 0 ]; then
  echo "SMOKE RED — do not ship. See QUALITY-BAR.md."
  exit 1
fi
echo "SMOKE GREEN."
exit 0
