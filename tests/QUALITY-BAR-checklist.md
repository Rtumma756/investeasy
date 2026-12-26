# InvestEasy regression checklist — run after EVERY fix or update

Gate (QUALITY-BAR.md, "Process rule"): no fix or update ships unless
**all** the automated scripts and this checklist are green.

- `bash tests/smoke.sh [BASE_URL]` — automated, run first. Must exit 0.
- `bash tests/zones.sh` — zone invariants, run second. Must exit 0.
- `node tests/render-audit.cjs [BASE_URL] 390` (+ `1280`) — the
  Matter-benchmark render gate, run third. Must exit 0. Screenshots in
  `/tmp/ie-audit/<host>-<width>` — eyeball them for section C below.
- `node tests/ui-round-probe.cjs [BASE_URL]` — the Dec 6 UI-round
  targeted probe (signal strip, badge height, column order, nav scroll,
  carousel motion, toast wording, bar values, outline colour). Must
  exit 0.
- This file — live-browser click-through, run last. Check each box only
  on the live (or preview) URL you actually opened, and note the URL +
  date next to any failure.
- Items marked **PHONE** can only be verified on his own phone. Never
  mark them verified from a desktop browser run.

Live: https://investeasy-sigma.vercel.app
Last full pass: UAT Dec 2, 2026 evening (all six checks pass — Top 20,
17 signals, S&D, paper trading, TFSA/RRSP, backtest). Benchmark fix
round Dec 5, 2026: render audit green at 390px + 1280px (headless
Chromium, local prod build AND live deployment
dpl_Fb3WV858x6M7abow2PnSPDouS7mA), smoke 13/13, zones green
(19 signals), both locally and live. UI/UX round Dec 6, 2026: build
clean, zones green (19 signals), smoke 13/13, render audit green at
390px + 1280px locally, ui-round-probe 11/11 + dark-mode outline
check — all locally, before deploy; live probe + parent UAT + phone
test follow after deploy.
Re-run this list after any change; do not assume the Dec 2 pass still holds.
Tiny-fix round Dec 6, 2026 (parent UAT of 7c4f834): money 2-decimals,
as-of spacing, footer inset — suites green locally (smoke 16/16,
zones 19 signals, render audit 390px + 1280px, ui-round-probe 11/11);
live probe + parent UAT + phone test follow after deploy.

## Automated (smoke.sh)

| # | Check | Covered by |
|---|-------|------------|
| A1 | Homepage HTTP 200 | smoke.sh |
| A2 | Sample signals count > 0 (was 17 on Dec 2 + Dec 3 live fetch; 19 after the Dec 4 zone-overlap fix) — guards the `deriveZones` zone fix | smoke.sh |
| A7 | Zone invariants: no overlapping zones, no signal inside its supply zone, labels match zoneLabel, Power-Chain figures match computed data | zones.sh |
| A8 | S&D search filters the full 500-stock universe + stock detail view reachable from Top 20 / Top 500 / signals / S&D (static guards) | zones.sh |
| A3 | "sample data as of Dec 24, 2026" + "not live quotes" + "~62 weekday bars" all on the page | smoke.sh |
| A4 | Disclaimer "Signals only — not advice. Paper trading only; no live orders, ever." on the page | smoke.sh |
| A5 | Top 20 Sample Screen, Market regime, Virtual $100k paper account render | smoke.sh |
| A6 | "No Indian stocks here" + "Which app is which" + "How it works — 3 steps" render | smoke.sh |

## Browser (live click-through)

### C — Matter-benchmark legibility (standing rule 10; render-audit + eyeball)
- [ ] **C1 — Render audit green at 390px and 1280px.** `node
  tests/render-audit.cjs [BASE_URL] 390` and `1280` both exit 0:
  every view 0px page overflow, no sticking elements, ZoneLadder badge
  inside its card (XOM + BA), no page errors.
- [ ] **C2 — Signal cards.** "Score N" badge is one line (no wrap)
  and one line tall (~20px, not stretched to the heading height);
  "Caution:" lines are dark amber (`text-warning-emphasis`), legible
  on white; entry / stop / target / R:R read in the labelled strip
  (Stop red, Target green); the reason states only the break of
  structure + score, not the same numbers again; linkage is a badge
  (Standalone needs no explanation line).
- [ ] **C8 — Dec 6 UI round.** Score is the 2nd column in Top 20 /
  Top 500 (visible at 390px without scrolling) and Position is 2nd in
  the S&D table; the mobile nav scrolls the active section into view
  (open Journal at 390px — its button is centred, not off-screen);
  carousel steps slide in from the direction of travel and toasts rise
  in; "Recompute now" toast names the bundled sample, never a "daily
  refresh"; the home signals bar shows its counts (1 armed, 18
  standalone); outline buttons on the photo background read clearly in
  both themes (light #1d4ed8 / #495057, dark #6ea8fe / #adb5bd).
- [ ] **C3 — Stock detail ladder.** For an edge-of-zone stock (BA,
  price ~96% of its ladder) the "▼ $price" badge sits fully inside
  the card; demand/supply labels never collide.
- [ ] **C4 — Charts carry their values.** LoopVisual bars show their
  error values and the legend is HTML (not shrunken SVG text);
  TimeMachine legend is HTML; PricePath caption states the $ range;
  StressBars caption states % units + best/worst day; ANT unlock bars
  show their sizes (303M … 3.0B) and match the list below them.
- [ ] **C5 — Backtest rows are compact.** Verdict notes fit ~5 lines;
  rows ≈80–90px tall at 390px, not ~300px. Progress reads 100% when
  it says "complete".
- [ ] **C6 — No hard-coded showcase figures.** Journal j1 carries no
  zone/score figures; ANT chart derives from ANT_UNLOCKS; Power-Chain
  cards match the S&D table (see B7).
- [ ] **C7 — View transitions.** Switching views fades in (0.25s);
  no instant-swap flash. Favicon loads (no 404 in the console).

### Ranking & signals
- [ ] **B1 — Top 20 Sample Screen is 20 rows, ranked.** Composite scores shown; spot-check
  one row against the stated weights (momentum 30%, value 20%, quality 20%,
  S&D setup 30%). All 20 verified Nov 29, 2026.
- [ ] **B2 — Sample Signals (Dec 24) lists signals (expect 9 on the Dec 24, 2026
  regenerated synthetic sample; was 19 on the Nov 25 sample).** Each shows score,
  demand zone, entry / stop / target at R:R 2.5:1, linkage state, regime,
  plain-language reason, "as of" stamp. Spot-check one signal's demand
  zone against the S&D table — the price must NOT also sit inside its
  supply zone (the Dec 4 bug: IPG and CVX did). If the list is empty,
  STOP — the zone regression is back (see QUALITY-BAR.md, open item 3);
  do not ship.
- [ ] **B3 — Buy ticket price is correct.** Open a buy ticket for a stock
  ranked outside the top 60 (e.g. CSCO, ranked 145th on Nov 29) and confirm
  the price line matches the ticket's own stock, not another stock's price.
  (Nov 29 bug: CSCO ticket showed NVDA's $186.40.)
- [ ] **B4 — Full Top 500 is browsable**, not just the Top 20; the buy-ticket
  dropdown lists the full 500. (Nov 29 gap, fixed same day.)

### Supply & demand, linkage, backtest
- [ ] **B5 — S&D module shows zones (expect 20 on current data).** Zones are
  BOS-validated; config import/export round-trips
  `PriceAction_SupplyDemand_v1` with min R:R 2.5.
- [ ] **B12 — S&D search finds any of the 500 + stock detail view.** In
  Supply & Demand, search MSFT, CVX and XOM — each must show its demand
  + supply zones, badge and price (they are ranked 134 / 171 / 38, so
  they are NOT in the Top 20; the Dec 4 bug returned "No zones match"
  for all three). Click a symbol in the Top 20, Top 500, a signal card
  and the S&D table — each must open the stock detail view showing both
  zones, BOS state, score breakdown and (for XOM, a live signal) entry /
  stop / target; Back returns to the view you came from. Expected:
  MSFT $478.90, demand $461.21–$477.46, supply $481.07–$497.31, mid,
  BOS no; CVX $158.40, demand $152.60–$157.71, supply $158.84–$163.95,
  mid, BOS yes; XOM $151.20, demand $146.64–$151.82, supply
  $152.96–$158.14, demand, BOS yes.
- [ ] **B6 — SQ demand zone vs CARR supply zone.** Note the values: they were
  exactly duplicated on Dec 2 (sample-data artefact). If they differ now,
  say so in the report — do not silently "fix" sample data.
- [ ] **B7 — Power-Chain states are reachable.** Leader-confirmed, armed,
  and cancelled chains each show their reason (NVDA→XOM/NEE confirmed,
  MSFT→CVX/COP armed, AMZN→OXY/SLB cancelled on current data). Every
  figure in the cards must match the computed data: NVDA $186.40 in
  demand zone $180.68–$187.48, score 58; XOM $151.20 in demand zone
  $146.64–$151.82, RSI 56, a live signal; MSFT $478.90 mid-zone;
  AMZN $232.10 mid-zone. If any figure disagrees with the S&D table,
  STOP — the chain copy has gone stale again (see QUALITY-BAR.md,
  open item 3).
- [ ] **B8 — Walk-forward years genuinely differ.** Open the walk-forward view
  for a stock: Year 1 (Nov 2024–Oct 2025) and Year 2 (Nov 2025–Nov 2026)
  figures must NOT be byte-identical copies of the full-period row.
  (Nov 29 bug: identical copies; fixed with independent per-year draws.)
- [ ] **B9 — Backtest verdicts honest.** Mean reversion shows its failing
  expectancy (−0.58R) rather than hiding it; Growth Momentum's −26.87%
  drawdown is visible in the Stress view with the "stop caps one trade,
  not the portfolio" caveat.
- [ ] **B10 — Loss-limit table.** Worst case META short −$242.88 = 0.24% of
  the $100k account, within the 1% per-trade limit.

### Paper trading & portfolio
- [ ] **B11 — Paper buy persists across reload.** Buy a small paper position
  (Nov 29 proof: AAPL $1,000 TFSA at $262.30 = 3.8124 shares, cash
  $100,000 → $99,000), reload, confirm the position and cash are still there.
- [ ] **B12 — Portfolio report adds up.** The console report's holdings value
  must equal the sum of its own table rows, including any paper position.
  (Nov 29 bug: report was exactly $1,000 short — the AAPL position excluded.)
- [ ] **B13 — TFSA / RRSP / non-registered / IRA buckets render**, with CAD
  totals at live FX.
- [ ] **B14 — Robo "Tilt now" sums to 100%.** Cash is the residual; reasons
  must match the numbers and the regime shown (e.g. no "trimming the sleeve"
  while the tilt rose, no "risk-on" reason while the regime says
  "Mixed / choppy"). (Nov 29 bug: summed to 95% with contradicting reasons.)
- [ ] **B15 — Calendar shows ANT unlocks** (Dec 15, 2026: 303M; Jan 5, 2027:
  303M; Jan 19, 2027: 353M; Feb 26, 2027: 353M) with the 4th-tranche date
  conflict (Feb 26 vs Feb 2) still flagged as unconfirmed.

### Genie, scope, honesty copy
- [ ] **B16 — Genie is Talk-only.** Open Genie: voice session UI only — no
  text input box, no typed messages, no chips, no chat history. Closing the
  session leaves no persisted conversation (check: reopening starts fresh).
- [ ] **B17 — No billing / paywall anywhere.** No price, no checkout, no
  "upgrade" prompt. (Free now, freemium later — his decision.)
- [ ] **B18 — Disclaimer on every view.** Short line on each view; full text
  behind "Learn more". 20–30% profit goal, if shown, is worded as
  aspiration, never a guarantee.

## Phone only (his device — never claim verified from desktop)

- [ ] **P1 — Genie voice quality.** Talk to Genie on his phone: answers
  grounded in the app's own data, voice path named in plain words
  ("Live voice (Gemini)" / "Browser voice"). No phone confirmation on
  record as of Dec 3, 2026.
- [ ] **P2 — 390px mobile fit.** Open the live site on his phone: no
  horizontal overflow on the home view, Top 20, signals, paper trading,
  and backtest views. (Dec 2 390px sweep covered InvestEasy but its
  outcome was never recorded.)
- [ ] **P3 — Paper-trade flow on his phone.** Place a paper buy end to end
  on the phone and confirm it persists after reload.

## If anything fails

1. Note the failing check, the URL, and the date in the fix report.
2. Fix only the failing item; re-run `bash tests/smoke.sh` AND the
   affected checklist section.
3. Never drop a standing rule to make a check pass — if a rule and a fix
   conflict, stop and ask him.
