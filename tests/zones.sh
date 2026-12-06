#!/usr/bin/env bash
# Zone invariant check — run after EVERY fix touching zones, signals, or
# Power-Chain copy. No fix ships unless this exits 0 (see QUALITY-BAR.md).
# Uses tsx (fetched via npx on first run) to execute the repo's own TS.
set -u
cd "$(dirname "$0")/.."
failures=0
npx -y tsx tests/zone-invariant.ts || failures=1

# --- S&D search + stock detail view (static guards, Dec 4 fix) ---
# The S&D search must filter the full 500-stock universe (not the Top 20),
# and a stock detail view must exist, reachable by clicking a symbol in the
# Top 20 / Top 500 / signals / S&D views. The Dec 4 bug: the search only
# filtered the Top 20, so MSFT, CVX and XOM returned "No zones match".
sgrep() { # sgrep <name> <pattern>
  if grep -q "$2" components/InvestEasyApp.tsx; then echo "PASS: $1"; else echo "FAIL: $1"; failures=1; fi
}
sgrep "S&D search filters the full universe (stocks, not top20)" "sdRows = (sdQuery ? stocks : top20)"
sgrep "S&D search matches name and sector, not just symbol" "s.name.toLowerCase().includes(sdQuery)"
sgrep "Stock detail view exists" 'view === "stock"'
sgrep "Detail view opened from Top 20" 'openStock(s.symbol, "top20")'
sgrep "Detail view opened from Top 500" 'openStock(s.symbol, "top500")'
sgrep "Detail view opened from signals" 'openStock(s.symbol, "signals")'
sgrep "Detail view opened from S&D table" 'openStock(s.symbol, "supply")'
sgrep "Detail view shows both zones (ZoneLadder)" "ZoneLadder"

if [ "$failures" -gt 0 ]; then
  echo "RESULT: ZONE CHECKS RED — do not ship. See QUALITY-BAR.md."
  exit 1
fi
echo "RESULT: ZONE CHECKS GREEN."
exit 0
