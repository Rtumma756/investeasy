# InvestEasy — Stock Analysis (Paper Trading)

Free personal stock-analysis tool for US + Canadian stocks. A facilitator tool — signals with their rule basis shown, never advice. Paper-only: no broker is connected and no live order is ever placed.

## Which app is which

- **InvestEasy (this app) — US + Canada.** Top 500 US + Canada stocks (NYSE, Nasdaq, TSX), Top 20 Buy ranking, supply & demand zones, Power-Chain linked triggers, backtesting, $100k paper trading, TFSA/RRSP tracking.
- **IndiaInvest — India only.** NSE NIFTY 50/500 and BSE stocks, ranked signals, paper trading in ₹. No US or Canadian stocks.
- **Strategy Lab (Pilotfolio) — strategies.** Six AI-model strategies, leaderboard, 2-year History Lab. For testing strategies, not picking single stocks.

InvestEasy's signature is Top 20 Buy + supply & demand: every signal shows its zone, its break-of-structure confirmation, and entry / stop / target at R:R 2.5:1.

## Shared investing engine

Scoring, zone labels, R:R levels, regime labels, the deterministic PRNG/hash, and the SMA/RSI/ATR indicators live in one place: `@shared/investing` (source of truth `Rtumma756/shared`, vendored here at `lib/@shared/investing/` via `node scripts/sync.mjs ~/workspace/investeasy investing`, version stamped in `VERSION.json`). InvestEasy consumes it for its ranking, signals, and regime. Deliberately NOT unified: InvestEasy's window-low zone derivation + BOS gate, IndiaInvest's quote/fundamentals scoring + index linkage, and Pilotfolio's strategy-rule backtests are genuinely different methods and stay in their apps — IndiaInvest and Pilotfolio still carry their own live copies of the shared pieces, and migrating them onto `@shared/investing` is follow-up work.

## What it does

- **Top 500 US+Canada ranked** — composite score (momentum 30%, value 20%, quality 20%, supply/demand setup 30%), Top 20 Buy home view
- **Today's Buy Signals** — score ≥ 45 with a live long supply/demand setup, entry/stop/target/R:R, linkage state, regime, plain-language reason, "as of" date/time
- **Supply & Demand module** — BOS-validated swings, pre-impulse-candle zones, min R:R 2.5 default, JSON config import/export (`PriceAction_SupplyDemand_v1`)
- **AI↔energy linkage + Power-Chain Linked Triggers** — leader confirms → arm follower → follower confirms or chain cancels with reason
- **Backtesting + auto-tune** — 2-year backtest per stock (monthly bars Dec 2024–Dec 2026), peak/valley scorecards, walk-forward split, time-machine test (no look-ahead), closed-loop learning with overfitting rollback, strategy-health panel
- **Loss-limit verification** — 1% risk per trade; worst case in the verification table is a META short at −$242.88 = 0.24% of the $100k paper account. Mean Reversion honestly fails at −0.58R. The 12% per-trade stop caps a single trade, not the portfolio (Growth Momentum backtest drew down −26.87% via re-entries — shown in the Stress view)
- **Paper trading** — virtual $100k, fractional shares, historical replay, GTT-style standing triggers (up to 1 year, OCO target+stop), basket orders with total cost up front
- **Portfolio tracking** — TFSA/RRSP/non-registered/IRA, CAD totals at the bundled sample FX rate (illustrative, not live)
- **Calendar** — earnings/events including ANT lock-up unlocks (Dec 15, 2026: 303M, elapsed before this sample; Jan 5, 2027: 303M; Jan 19, 2027: 353M; Feb 26, 2027: 353M — 4th-tranche date conflicts with Feb 2 in some sources)
- **Trade journal, market regime indicator, Learn hub, broker-fit guide, no-code rule builder, Console-style reports**
- **InvestEasy robo mode** — Fidelity Go + Wealthsimple hybrid; allocation tilts on the frozen sample signals (illustration, never advice) with plain-language reasons
- **Personal/Shared mode toggle** — Personal (default) may tailor to holdings/watchlist; Shared is strictly impersonal

## Data honesty

Bundled **synthetic** sample data regenerated for **Dec 24, 2026** (refreshed Dec 25, 2026) — not real quotes, not live quotes. Daily bars cover only ~62 weekday bars (~3 months, Sep 30 – Dec 24, 2026; holidays not modelled); the 2-year validation runs on synthetic monthly bars Dec 2024–Dec 2026. A deeper daily data source is still needed for a true 2-year daily test. Connect a live quote source before using any figure to place a real order (this app never places one).

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
```

## Deploy (Vercel)

Push to GitHub, then in Vercel: **Add New → Project → Import** `Rtumma756/investeasy`. Framework preset: Next.js. No environment variables needed — no API keys, no paid APIs, no secrets. Every deploy gets a preview URL; production is the `main` branch.

**Routes:** `/` is the landing page (front door, Dec 6, 2026); the app itself lives at `/app` — the landing's "Launch app" opens it in one click. The in-app home view, its hero, 3-step "How it works" and "Which app is which" are unchanged inside the app.

## Stack

Next.js 16 + React 19 + TypeScript (strict) + Bootstrap 5.3. All client-side with bundled data. No backend, no database.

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
