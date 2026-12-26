# InvestEasy quality bar — the good aspects, kept

This file is the permanent record of what is good about InvestEasy and must
never be lost to a new fix. Every item is covered by the regression suite
(`tests/smoke.sh` + `tests/zones.sh` + `tests/render-audit.cjs` +
`tests/ui-round-probe.cjs` + `tests/QUALITY-BAR-checklist.md`), and no fix
or update ships unless the suite is green.
Last updated: Dec 6, 2026.

Live: https://investeasy-sigma.vercel.app
Repo: `~/workspace/investeasy` (see "Which checkout is live" below).
Built Nov 28, 2026. Free tool for his own investing — US + Canada stocks.

## Standing rules (never drop)

1. **Free now, freemium later — no billing.** No paywall, no paid tier, no
   API keys, no secrets, no environment variables needed (README, Deploy).
   A future freemium step is a decision for him, not something a fix may
   introduce quietly.
2. **Facilitator tool, never investment advice.** Signals show their rule
   basis; nothing is a recommendation to buy or sell. The short disclaimer
   ("Signals only — not advice. Paper trading only; no live orders, ever.")
   stays on every view, with the full text behind "Learn more".
3. **Paper-only, always.** No broker is connected and no live order is ever
   placed. The $100,000 account is virtual.
4. **Data honesty, on screen.** Bundled data is SYNTHETIC sample data
   regenerated for Dec 24, 2026 (refreshed Dec 25, 2026) — not real
   quotes, not live quotes — and the page says so, with computed age
   (Frozen ≤7 days, Stale after). The ~62 weekday daily bars
   (Sep 30 – Dec 24, 2026, holidays not modelled) limit is stated
   wherever daily bars are used; the 2-year validation runs on
   synthetic monthly bars Dec 2024–Dec 2026. Sample
   figures must never be presented as live quotes, and a fix must never
   remove or soften the as-of / sample disclosure.
5. **Loss-limit honesty.** Failures are shown, not hidden: mean reversion
   fails at −0.58R; the 12% per-trade stop caps a single trade, NOT the
   portfolio (Growth Momentum drew down −26.87% via re-entries — shown in
   the Stress view). A fix must never hide a failing strategy or imply a
   per-trade stop is a portfolio cap.
6. **The 20–30% profit goal is aspiration, not a guarantee.** Never worded
   as a promise or an expected return.
7. **US + Canada only.** No Indian stocks here — those live in IndiaInvest.
   No strategy lab here — that is Pilotfolio. The "Which app is which"
   section stays, so the three apps are never confused.
8. **Genie is Talk-only.** Voice, no typing: no text input, no typed
   messages, no chips, no persisted chat history. Talk turns live in
   memory only and are wiped when the session ends. (User direction
   Nov 29, 2026; `components/Genie.tsx` header.)
9. **ANT unlock dates stay honest.** The 4th-tranche date conflicts
   (Feb 26, 2027 vs Feb 2, 2027 in some sources) stays flagged as
   unconfirmed until checked against the 424B4 — never silently pick one.
10. **The ChatGPT "Matter financial intelligence" dashboard is the
    quality benchmark for every screen** (user, Dec 5, 2026 — see
    `~/workspace/docketca/DOCKETCA-MATTER-PAGE-REVIEW.md` and
    `DOCKETCA-FINANCIAL-INTELLIGENCE.md`). Clean typography and
    hierarchy, generous spacing, restrained colour (one accent + muted
    neutrals, colour never the only signal), a visible value on every
    bar/segment, axes with units, every label fully legible at 390px
    (no truncated labels, no dropped chart labels, no clipped pills,
    no overflow), every figure computed live from the underlying data
    (never hard-coded showcase numbers), smooth transitions between
    screens and states. A chart that drops labels or a table that clips
    a pill fails the bar, wherever it appears. Signals-only /
    paper-only disclaimers stay on every view.

## Proven-good aspects (with evidence)

1. **Top 500 US + Canada ranked, Top 20 Buy on the home view.**
   Composite score: momentum 30%, value 20%, quality 20%, supply/demand
   setup 30%. First test Nov 29, 2026 (2:06–2:10 a.m. EST, fresh tab):
   all 20 composite scores verified against the stated weights. UAT
   Dec 2 evening: Top 20 20/20 pass.
2. **Today's Buy Signals — 19 signals (17 before the Dec 4 zone-overlap
   fix).** Score ≥ 45 with a live long supply/demand setup, entry / stop /
   target at R:R 2.5:1, linkage state, regime, plain-language reason,
   "as of" stamp. UAT Dec 2 evening: 17 signals R:R 2.5:1 pass. Live
   fetch Dec 3, 9:03 p.m. UTC: "17 buy signals from the Top 500 — 0
   chain-confirmed · 2 armed · 15 standalone". Dec 4 overlap fix:
   CVX left the list (genuinely mid-zone once zones stopped overlapping)
   while CLF, WMT and MRNA joined — 19 signals, none priced inside its
   own supply zone (see open item 3).
3. **Supply & demand module.** BOS-validated swings, zones from each
   stock's own daily bars (window low/high, never overlapping — see open
   item 3), min R:R 2.5 default, JSON config import/export
   (`PriceAction_SupplyDemand_v1`). UAT Dec 2 evening: S&D 20 zones pass.
   The S&D explainer ("How a zone is built") now describes the real
   method (window low/high + BOS gate), not impulse candles — the old
   copy was stale since d084585.
4. **Backtesting + auto-tune, honestly computed.** 2-year backtest per
   stock on monthly bars Nov 2024–Nov 2026; walk-forward (tune year 1,
   test untouched year 2) with independent draws per year; time-machine
   test with no look-ahead; closed-loop learning with overfitting
   rollback; strategy-health panel. UAT Dec 2 evening: backtest
   10 pass, 0 fail. (Walk-forward years were byte-identical copies on
   Nov 29 — found in the first test, fixed the same day; the suite now
   guards that the two years differ.)
5. **Loss-limit verification is demonstrable.** 1% risk per trade; worst
   case in the verification table is a META short at −$242.88 = 0.24% of
   the $100k paper account. (README + `lossLimitCheck()` in
   `lib/engine.ts`.)
6. **Paper trading works and persists.** Virtual $100k, fractional
   shares, historical replay, GTT-style standing triggers (up to 1 year,
   OCO target+stop), basket orders with total cost up front. First test
   Nov 29: AAPL paper buy ($1,000 TFSA at $262.30 = 3.8124 shares,
   cash $100,000 → $99,000) persisted after reload. UAT Dec 2 evening:
   paper trading pass.
7. **TFSA / RRSP tracking.** Portfolio tracking across TFSA / RRSP /
   non-registered / IRA, CAD totals at live FX (live: $100,000 =
   $142,470 CAD). UAT Dec 2 evening: TFSA/RRSP pass.
8. **Earnings calendar with ANT unlocks.** Dec 15, 2026: 303M;
   Jan 5, 2027: 303M; Jan 19, 2027: 353M; Feb 26, 2027: 353M — sized
   as % of float, with the 4th-tranche date conflict flagged (see
   standing rule 9). First test Nov 29: ANT unlocks listed.
9. **Power-Chain linked triggers.** AI leader confirms → arm follower →
   follower confirms or chain cancels with reason. First test Nov 29:
   linkage works (leader confirms / fails simulation present).
10. **Five Nov 29 number errors found and fixed, final check passed.**
    (a) Buy ticket showed NVDA's $186.40 price on a CSCO $305.75 ticket
    — both dropdowns now list the full 500. (b) Walk-forward years were
    copied, not computed independently. (c) Robo "Tilt now" summed to
    95% with reasons contradicting the numbers — cash is now the
    residual, so tilts always sum to 100%, and reasons are written from
    the same numbers shown. (d) Portfolio console report was $1,000
    short of its own table (excluded the AAPL paper position). (e) No
    browsable Top 500 ranking existed. Each is a regression item below.
11. **3-step "How it works" on the landing.** See the Top 20 Buy →
    Check the signal → Practise it, paper only. Live fetch Dec 3
    confirms it renders. (Standing 3-step pattern for all builds.)
12. **Genie Talk-only live.** Gemini Live first (ephemeral token from
    `/api/genie-live-token`, key never reaches the browser), Web Speech
    fallback, panel always names the active path in plain words.
    Answers are grounded in this app's own data and curation
    (`lib/genie.ts`). Voice quality on his phone is NOT yet confirmed —
    see phone-test items.
13. **S&D search covers all 500 + stock detail view.** The Supply &
    Demand search searches every stock's zones (symbol, name or
    sector), not just the Top 20 — MSFT (rank 134), CVX (171) and XOM
    (38) all resolve with their demand + supply zones. Clicking a
    symbol in the Top 20, Top 500, signals or S&D table opens a stock
    detail view showing both zones (with a price-position ladder), BOS
    state, score breakdown and — for signals — entry / stop / target.
    Fixed Dec 4, ~7:30 p.m. Guarded by `tests/zones.sh` static checks
    + live UAT (checklist B12).
14. **Matter-benchmark fix round, Dec 5, 2026.** Audited every view
    against standing rule 10 at 390px + 1280px (headless Chromium,
    `tests/render-audit.cjs` — new gate). Gaps found and fixed: (a)
    signal-card "Score N" badge wrapped to two lines — now `text-nowrap`;
    (b) amber `text-warning` caution/legend text (~1.6:1 on white) —
    now `text-warning-emphasis` in all four spots; (c) ZoneLadder price
    badge stuck out past the card edge for edge-of-zone stocks (BA at
    95.7% of its ladder) — now clamped inside the ladder; (d)
    LoopVisual / TimeMachineVisual legends lived inside the SVG and
    shrank to ~6px at 390px — now HTML legends, LoopVisual bars carry
    their values, PricePath caption states the $ range, StressBars
    caption states % units + best/worst day; (e) backtest verdict notes
    wrapped to ~15 lines in a ~90px column (rows 301px tall) — notes
    trimmed + Verdict column min-width 200px (rows now 82px);
    (f) journal seed j1 hard-coded stale NVDA figures ($172–$179,
    score 82 — the same disease as the Dec 4 Power-Chain copy) —
    reworded with no figures; (g) ANT unlock chart hand-duplicated
    ANT_UNLOCKS (dates, sizes, scale max) — now derived from it;
    (h) backtest progress could read "complete" at 80% — completion
    now sets 100%; (i) views swapped instantly — now a 0.25s fade-in
    (disabled for reduced motion); (j) favicon.ico 404'd on every load
    — `app/icon.svg` added. Render audit green at 390px + 1280px
    locally (13/13 views + XOM/BA detail, 0 page errors) and live
    after deploy (deployment dpl_Fb3WV858x6M7abow2PnSPDouS7mA);
    smoke 13/13, zones green (19 signals) locally and live.
15. **Top-notch UI/UX round, Dec 6, 2026** (wireframe + Framer motion +
    ProtoPie interaction lessons — see
    `~/workspace/wireframes/framer-protopie-study.md`). Audited every
    screen against the Matter benchmark, the UpTicker/SaaS-Wireframer
    structures, Framer-style motion and ProtoPie-style feedback; nine
    gaps found and fixed, no new features, no structure change: (a)
    signal reason restated entry/stop/target a third time — reason now
    carries only the break of structure + score, in `lib/engine.ts`;
    (b) entry/stop/target were small running text — now a labelled
    `TradeLevels` strip (Entry / Stop red / Target green / R:R) shared
    by the signals cards and the stock detail signal card, so both
    render the levels identically; linkage is a badge (Chain-confirmed
    / Armed / Standalone / Cancelled) with the explanation shown only
    when there is a chain to explain — the "No chain link" line that
    repeated identically on 18 of 19 cards is gone; (c) buttons sat
    directly on the photo background and lost contrast ("View the full
    Top 500 ranking →", "Print report", stock-detail action row, Top
    500 pagination, Journal/Portfolio header buttons) — the scrim
    selector list now covers section-level `.btn`, `.d-flex` and `nav`
    in both themes, and the outline-button colours are theme-scoped
    (light: primary #1d4ed8 ≈ 6.3:1, secondary #495057 ≈ 7.3:1; dark:
    primary #6ea8fe ≈ 7.6:1, secondary #adb5bd ≈ 9:1 — Bootstrap's
    compiled #0d6efd/#6c757d ignored the app's --bs-primary override
    and sat under 4.5:1); links now follow the brand blue
    (--bs-link-color #2563eb, 5.1:1 on white); (d) Score was cut at the
    right edge at 390px in Top 20/Top 500 — Score now sits right after
    Stock (Price 3rd) in both tables, and Position is 2nd in the S&D
    table; (e) the Score badge was flex-stretched to 44px tall — the
    card header row is now `align-items-start`, badge 20px; (f) the
    mobile nav never scrolled the active section into view — it now
    smooth-scrolls the active button to the centre on every view
    change, and the active button carries `aria-current="page"`;
    (g) carousel content swapped instantly and toasts appeared with no
    transition — steps now slide in from the direction of travel
    (`useCarousel` tracks `dir`; the keyed inner wrapper replays the
    animation while the focusable outer div never remounts, so
    arrow-key navigation keeps focus) and toasts rise in, both
    disabled for reduced motion; (h) the "Recompute now" toast
    claimed a "daily refresh" that does not exist — it now states the
    bundled sample date and the signal count, and that there is no
    live feed to refresh from; (i) the home "At a glance" signals bar
    was almost all grey with no values — segments ≥5% wide now carry
    their count inside the bar (1 armed, 18 standalone; the 0 segment
    has no width to label, the line below still states all three).
    Gate: build clean; zones green (19 signals); smoke 13/13;
    render audit green at 390px + 1280px locally (0 page errors);
    new `tests/ui-round-probe.cjs` 11/11 (strip cells, badge height,
    column order, nav scroll + aria-current, carousel slide-in,
    toast wording, bar values, outline colour) + dark-mode
    outline-primary #6ea8fe — all locally, before deploy. Live probe
    + parent UAT + his phone test follow after deploy.
16. **Tiny-fix round, Dec 6, 2026** (parent UAT of 7c4f834: 5/7 pass,
    2 mobile-only items unverified at desktop width). Three nits, no
    new features: (a) money figures dropped the trailing zero — CSCO
    detail "Supply $312.98–$322.3", XOM signal strip "$151.2". Two
    root causes: raw number interpolation in `TradeLevels`
    (entry/stop/target), `ZoneLadder` (demand/supply labels +
    aria-label), the Top 20 / Top 500 "D …" sub-lines, the
    signals-card and stock-detail demand-zone lines, the S&D table
    zone columns, and the GTT list; plus `toLocaleString("en-CA",
    { maximumFractionDigits: 2 })` with no minimum on account / cash /
    holdings totals. Fix: shared `money()` (toFixed(2)) and
    `moneyGrouped()` (en-CA, min 2 / max 2) in `app/page.tsx`, used at
    every $ call site. The intentional whole-dollar
    `maximumFractionDigits: 0` figures ($100,000) are untouched.
    (b) "Data as ofNov 25, 2026" — the space was a trailing space in
    bare JSX text, separated from the date by React's `<!-- -->`
    hydration marker, so text extraction could drop it (the served
    HTML and the visual render both had the space). All four "as of"
    phrases now render as single template-literal expressions.
    (c) footer line slightly clipped at its left edge — the footer
    scrim panel had zero padding, so the text sat flush against the
    panel edge; the footer now has its own padding rule (0.75rem
    sides, 0.5rem bottom) in `globals.css`, separate from the shared
    scrim selector list. Confirmed, not a defect: the carousels DO
    render below the mobile breakpoint — Learn (8 lessons) and
    Backtest deep-dives (4) both show Previous / Next + dots at 390px
    (render-audit screenshots) with directional slide-in animation
    (ui-round-probe Fix 6: slide-next + slide-in-right after Next);
    the mobile nav scroll-into-view applies to the `d-lg-none`
    mobile nav strip (ui-round-probe Fix 5: Journal button centred +
    aria-current). Regression guards: render-audit now scans every
    rendered view + both stock details for a 1-decimal $ figure,
    checks the footer inset ≥ 8px on Home, and checks carousel dots +
    directional slide class on Learn / Backtest; smoke.sh now fails
    on a 1-decimal $ figure or "as ofNov" in the live homepage text,
    plus a source guard against bare `as of {DATA_AS_OF}` JSX text.
    Gate: tsc clean; build clean; zones green (19 signals); smoke
    16/16 locally (13 prior + 1-decimal-$ scan + as-ofNov check +
    source guard); render audit green at 390px + 1280px locally (0
    page errors; footer inset 12px both widths; carousels 4 + 8 dots
    with slide-next); ui-round-probe 11/11 locally (strip cells now
    $391.96 / $382.56 / $415.46 — all 2 decimals). CSCO detail
    re-checked directly: Supply $312.98–$322.30, Market cap $384.70B,
    zero 1-decimal $ figures on the view. Live probe + parent UAT +
    his phone test follow after deploy.

17. **Hero landing page at `/`, app at `/app` — Dec 6, 2026.** The
    front door (pattern W6 in `~/workspace/design-templates/TEMPLATES.md`;
    Framer picks Clario + Asset for finance dashboards): sticky nav
    (logo, links, one "Open app" CTA), dark-navy hero with one-line value
    ("US & Canada stocks, ranked.") + dual CTA ("Launch app →" to /app,
    "See how it works"), a live "today" card (computed signal count,
    regime, top 3 ranked stocks), a 4-stat proof band, six short feature
    cards with small SVG visuals, How it works in 3 steps (same copy as
    the in-app steps), a Free band ("Free — no account, no card, no
    paywall."), "Which app is which", the data-honesty disclosure and
    the signals-only / paper-only stance, closing CTA + minimal footer.
    Every figure is computed from the same bundled data and engine the
    app uses — never hard-coded showcase numbers. Entrance is a 0.35s
    fade + rise, staggered, disabled for reduced motion. The move only
    re-homed the app: `app/page.tsx` became
    `components/InvestEasyApp.tsx`, rendered by the thin `app/app/page.tsx`
    wrapper — no app screen, data, seed, entry flow, TradeLevels strip,
    Score column order, "At a glance" counts, recompute toast copy,
    zones (45% cap), 19 signals, S&D search or money formatting changed.
    Gate: tsc clean; build clean (routes `/` + `/app`); smoke 25/25
    (hero 8 + /app 17); zones green (19 signals); render audit green
    at 390px + 1280px locally (hero + all 13 views + XOM/BA detail,
    0 page errors); ui-round-probe 11/11. Live: deployment
    dpl_9K8SvrwGiGDRkFiZxuCa9hhX1wRB (commit 8c629f9) READY; live
    smoke 25/25 green; live hero confirmed via fetch (headline, 19
    signals, regime, top 3, features, 3 steps, free note, closing CTA).
    Live render audit could NOT run from this sandbox — headless
    Chromium hits ERR_TUNNEL_CONNECTION_FAILED reaching the live site
    (curl + the runtime fetcher reach it fine; the identical production
    build passed the audit locally at both widths). Parent UAT + his
    phone test still owed.

## Known artefacts and open items (not bugs to fix silently)

1. **SQ demand zone duplicates CARR supply zone exactly.** UAT Dec 2
   evening: sample-data artefact, disclosed, not a logic error. Do not
   "fix" by hand-editing sample data without his call.
2. **R:R uniformly 2.5:1 everywhere.** UAT Dec 2 observation — a
   consequence of the fixed minimum, not a bug. Recorded so a future
   "all R:R identical" report is not treated as new.
3. **Zone / Signals history — READ BEFORE TOUCHING `lib/data.ts`.**
   The old code anchored demand/supply zones to the CURRENT price
   (demand 3–6% below, supply 4–7% above), so price could never sit
   inside either zone and every stock read "mid" — `todaysSignals()`
   then always returned `[]` and the Signals page was permanently
   empty. This repo now derives zones from each stock's own daily bars
   (window low/high + BOS gate, `deriveZones()` in `lib/data.ts`,
   commit d084585), and the live site shows 17 signals — the page is
   NOT empty live (verified Dec 3, 9:03 p.m. UTC). The regression suite
   guards the fixed behaviour: Today's signals count must stay above 0.
   Whether that fix went live with his explicit call or ahead of it is
   still NOT confirmed from the record — confirm with him before
   treating the fix as approved history. Push verified Dec 3, 9:06 p.m.
   UTC: local main d4b0d7d == origin/main HEAD, so the fix is on GitHub
   main and the live site serves it. Do not revert it
   silently, and do not re-apply it elsewhere.
   **Dec 4 overlap fix — the fix was incomplete, and this is what was
   still wrong.** d084585 derived zones from the window low/high, but
   with only ~62 bars the range is often narrower than the two 4% zone
   widths combined (8%): 167/500 stocks had demandHigh ≥ supplyLow, so
   37 stocks sat inside BOTH zones at once and zoneLabel picked
   "demand" arbitrarily — live buy signals IPG and CVX were priced
   inside their own supply zone. The Signals page was not empty, but
   the zones it showed were wrong. Fix (Dec 4, explicitly ordered by
   him ~7:14 p.m.): each zone width is capped at 45% of the window
   range, so a mid band of ≥10% of the range always remains and zones
   can never overlap (wide-range stocks keep the full 4% widths).
   Result: 0 overlaps, 0 stocks in both zones, 19 signals (CVX out —
   genuinely mid; CLF, WMT, MRNA in). The Power-Chain cards had the
   same disease in copy form — hardcoded figures that contradicted the
   computed data (NVDA "demand zone $172–$179, BOS validated, score
   82" vs $180.68–$187.48 / no BOS / 58; XOM "$141–$147, RSI 58" vs
   $146.64–$151.82 / RSI 56; MSFT "mid-zone" while its label said
   demand; AMZN "broke below $218" while its price sat above its
   demand low). `powerChains()` now takes the computed stocks and every
   figure in the cards comes from that data; the three chain statuses
   stay the fixed demo scenario (confirmed / armed / cancelled) so all
   three states remain demonstrable. The regression suite guards both:
   `bash tests/zones.sh` (zone invariants) — proven to fail on the old
   code (167 overlaps, IPG + CVX) and green on the fix.
4. **India / NIFTY coverage is out of scope.** Deferred to phase 2; that
   coverage became IndiaInvest, a separate product. Zerodha research
   Nov 27–28: he holds PAN + NRE/NRO, so the Kite Connect NRI route is
   open for a future phase 2b — a decision for him, not a fix.
5. **390px mobile sweep — headless pass Dec 5, 2026; phone still owed.**
   `tests/render-audit.cjs` (Playwright/Chromium) clicks every view at
   390px and 1280px: page overflow 0px on all views, no sticking
   elements, ZoneLadder badge inside its card (XOM + BA edge case).
   That is a headless pass, not a phone pass — P2 (his phone) is still
   open. The Dec 2 evening 390px sweep outcome was never recorded;
   this replaces it as the standing check.

## Which checkout is live

`~/workspace/investeasy` is the live repo. Both local checkouts point at
the same GitHub remote (`Rtumma756/investeasy`), but only this one
matches the live site: its `lib/data.ts` derives zones from daily bars
(commit d084585) and wires the shared `@shared/investing` engine
(commit d4b0d7d), and the live site shows 17 buy signals with the
"Which app is which" differentiation copy. The sibling checkout
`~/workspace/investeasy-vercel` is STALE at commit 807cc89 — its
`lib/data.ts` still has the always-"mid" zone code, so a deploy from it
would empty the Signals page again. Do not use it as a deploy source,
do not edit both, and do not push from it. (No `.vercel` linkage exists
in either checkout; Vercel deploys from GitHub `main` per the README.)

## Process rule (user, Dec 3)

New fixes must never compromise the basics. Regression test cases run
after EACH fix or any update to hold the good aspects above. The suite
is the gate: no ship without green.

- Automated: `bash tests/smoke.sh [BASE_URL]` (default
  https://investeasy-sigma.vercel.app) — hero at `/` (200, headline,
  "Launch app" CTA to /app, free note, 3 steps, disclaimer, as-of +
  sample disclosure) and the app at `/app` (200, signals count above 0,
  data-as-of + sample disclosure, disclaimer, Top 20, regime, paper
  account, US+Canada-only copy). Must exit 0.
- Automated: `bash tests/zones.sh` — zone invariants on the repo's own
  code (no overlaps, no signal inside its supply zone, labels match
  zoneLabel, Power-Chain figures match computed data, signals > 0).
  Must exit 0.
- Automated: `node tests/render-audit.cjs [BASE_URL] 390` (and `1280`
  for desktop) — the Matter-benchmark render gate (standing rule 10):
  the hero at `/` (overflow 0, Launch-app CTA, free note, 3 steps) then
  every app view at `/app`, page overflow 0, no sticking elements,
  ZoneLadder badge inside its card (XOM + BA edge case), no page
  errors. Screenshots land in `/tmp/ie-audit/<host>-<width>` for
  eyeballing. Needs `playwright-core` (devDependency) + a Chromium
  binary (`$CHROME_PATH` or `~/.cache/ms-playwright`). Must exit 0.
  (Flake note Dec 6: under heavy parallel load on the shared VM the
  Chromium tab can close mid-audit — "Target page, context or browser
  has been closed" with no page errors and the completed views all OK.
  A re-run goes green; it is not a product failure. The hero + all
  views passed on the re-run at both widths.)
- Automated: `node tests/ui-round-probe.cjs [BASE_URL]` (default
  http://localhost:3107) — the Dec 6 UI-round targeted probe: signal
  TradeLevels strip cells + reason wording + badge height, Top 20
  column order, mobile-nav scroll + aria-current, carousel slide-in,
  Recompute toast wording, home bar values, outline-button colour
  (light). Must exit 0.
- Manual: `tests/QUALITY-BAR-checklist.md` — the browser click-through
  for every item the smoke script cannot see (paper trade persists,
  robo tilts sum to 100, walk-forward years differ, backtest verdicts,
  Genie Talk-only behaviour), plus the phone-test items.
- Phone-only items (his device, never claimed verified here): Genie
  voice quality, 390px mobile fit, paper-trade flow on his phone.

## Preview/production data isolation (2026-12-25, Preview only)

All user data lives in the browser (localStorage); there is no
server database. Storage keys are now namespaced by Vercel's injected
`VERCEL_ENV` (baked into the client at build time as `NEXT_PUBLIC_DATA_ENV`
via next.config; `lib/data-env.mjs`), never from client input or hostname:
production keeps the legacy keys unchanged (investeasy-paper / investeasy-theme — no migration, no
copy), Preview uses `<key>:preview`, development `<key>:development`.
A production-mode build with missing/unknown `VERCEL_ENV` fails closed:
nothing is read or written, fresh demo data shows in memory only, and a
banner says storage is disabled. Preview/Development builds show a
"separate from production" banner; production UI is unchanged. Local
`next dev`/tests count as development; a local production build must set
`VERCEL_ENV` explicitly (e.g. `VERCEL_ENV=development npm run build`).
Paper-only demo data; signals only, never advice. Residuals: older Preview deployments running pre-isolation code
still use the legacy keys on their own origin until superseded; browser
storage is per-origin, so this namespace is defence-in-depth, not a
server-side boundary.


## Sample refresh (2026-12-25, Preview only)

The stale Nov 25, 2026 sample was regenerated with a new seed
(`SAMPLE_SEED = 2026-12-24`, headline anchors jittered ±8%) for
Dec 24, 2026 — figures genuinely changed, not relabelled (9 sample
setups, zones demand 170 / mid 74 / supply 256). No free real-quote
source was reachable without a key, so the sample stays explicitly
synthetic — never presented as real or live quotes. Daily bars are
62 weekdays ending Dec 24, 2026; monthly bars Dec 2024–Dec 2026;
elapsed Dec 2026 calendar items removed, ANT Dec 15 unlock marked
elapsed (next Jan 5, 2027, 4th-tranche conflict still flagged).
Paper-only, never advice. Guarded by
`tests/sample-refresh-20261225.test.mjs`. Preview only — promotion
needs tester pass + his separate approval.
