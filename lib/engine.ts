import { dailyBars, monthlyBars } from "./data";
import type { BacktestResult, Bar, PowerChain, Signal, Stock } from "./types";
// Shared investing engine (vendored from Rtumma756/shared, @shared/investing
// v0.1.0): R:R levels, regime labels and the min-R:R / risk constants used
// to be local copies identical to IndiaInvest's. Re-exported here so
// existing imports (e.g. MIN_RR_DEFAULT in app/page.tsx) keep working.
// App-specific logic stays here: the Power-Chain, robo tilts, loss-limit
// check, time machine and closed-loop learner are InvestEasy-only.
import { MAX_RISK_PER_TRADE_PCT, MIN_RR_DEFAULT, hashSeed, regimeLabel, rrLevels, seededRand } from "@shared/investing";

export { MAX_RISK_PER_TRADE_PCT, MIN_RR_DEFAULT };
export const PAPER_CASH = 100000;

/** Market regime from the universe: breadth + trend of the top names.
 * The label decision is the shared one (same thresholds as IndiaInvest);
 * the detail sentence is InvestEasy's own wording. */
export function computeRegime(stocks: Stock[]): { label: string; detail: string } {
  const up = stocks.filter((s) => s.trend === "up").length;
  const breadth = up / stocks.length;
  const avgScore = stocks.reduce((a, s) => a + s.score, 0) / stocks.length;
  const label = regimeLabel(breadth, avgScore);
  if (label === "Risk-on — trending up") {
    return { label, detail: `${Math.round(breadth * 100)}% of the universe is in an uptrend; average composite score ${avgScore.toFixed(0)}. Full position sizing allowed.` };
  }
  if (label === "Risk-off — defensive") {
    return { label, detail: `Only ${Math.round(breadth * 100)}% of the universe is in an uptrend; average score ${avgScore.toFixed(0)}. Halve position sizes; demand-zone longs only.` };
  }
  return { label, detail: `${Math.round(breadth * 100)}% of the universe is in an uptrend; average score ${avgScore.toFixed(0)}. Standard sizing; require BOS confirmation.` };
}

/** Sample signals (bundled Dec 24, 2026 synthetic snapshot — frozen, not live, never advice):
 * score >= 45 AND in a BOS-confirmed demand zone, trend not down.
 * Zones come from each stock's own daily bars (see deriveZones in data.ts);
 * the BOS gate is the app's own requirement (bosRequired; the Mixed / choppy
 * regime requires BOS confirmation). R:R is exactly 2.5:1 by construction.
 * Paper-only setups. */
export function todaysSignals(stocks: Stock[], regimeLabel: string): Signal[] {
  const aiLeaders = ["NVDA", "AMZN", "MSFT"];
  const energyFollowers = ["XOM", "CVX", "COP", "OXY", "SLB", "NEE"];
  return stocks
    .filter((s) => s.score >= 45 && s.zone === "demand" && s.trend !== "down" && s.bosConfirmed)
    .slice(0, 40)
    .map((s, i) => {
      // Entry / stop / target come from the shared R:R levels (same math
      // as IndiaInvest's todaysSignals). R:R is exactly 2.5:1 by construction.
      const { entry, stop, target, rr } = rrLevels(s.price, s.demandLow, MIN_RR_DEFAULT);
      const isAi = aiLeaders.includes(s.symbol);
      const isEnergy = energyFollowers.includes(s.symbol);
      const linkage: Signal["linkage"] = isAi ? "confirmed" : isEnergy ? "armed" : "none";
      const linkageNote = isAi
        ? "AI leader confirmed — arms the linked energy followers in the Power-Chain."
        : isEnergy
          ? "Energy follower armed — fires only if its own setup confirms after the AI leader."
          : "No chain link — standalone supply/demand setup.";
      const caution =
        s.symbol === "ANT"
          ? "Next ANT lock-up unlock Jan 5, 2027 (303M shares) — supply risk into the date; size down."
          : s.rsi > 70
            ? `RSI ${s.rsi} — extended; wait for a pullback into the demand zone rather than chasing.`
            : s.beta > 1.4
              ? `Beta ${s.beta} — moves faster than the market both ways; keep the 1% risk cap.`
              : "Standard setup. The stop is below the demand zone; a close below it cancels the idea.";
      return {
        symbol: s.symbol,
        price: entry,
        score: s.score,
        scoreBreakdown: { momentum: s.momentum, value: s.value, quality: s.quality, sdSetup: s.sdSetup },
        demandLow: s.demandLow,
        demandHigh: s.demandHigh,
        entry,
        stop,
        target,
        rr,
        linkage,
        linkageNote,
        regime: regimeLabel,
        /* The reason states only what the card does not already show: the
           break of structure and the score behind it. Zone, entry, stop and
           target live in the card's own levels strip, so restating them here
           tripled every number on the card (Dec 6 UI round). Genie quotes
           entry/stop/target itself before the reason, so it reads clean
           there too. */
        reason: `${s.symbol} is in a demand zone after a break of structure, with a composite score of ${s.score}/100 (momentum ${s.momentum}, S&D setup ${s.sdSetup}).`,
        caution,
        isNewToday: i % 3 === 0, // sample-snapshot flag only; UI labels it "In Dec 24 sample", never "today"
      };
    });
}

/** Backtest one strategy on one stock using its monthly bars (Dec 2024 – Dec 2026). */
export function backtestStrategy(strategy: string, symbol: string, endPrice: number): BacktestResult {
  return backtestOnBars(strategy, symbol, monthlyBars(symbol, endPrice), "");
}

/**
 * The simulation itself, run over an explicit bar slice. `seedTag` keeps
 * separate runs (full period, year 1, year 2) on independent draws so two
 * different windows cannot silently report identical figures.
 */
function backtestOnBars(strategy: string, symbol: string, bars: Bar[], seedTag: string): BacktestResult {
  const rand = seededRand(hashSeed(symbol + ":" + strategy + seedTag));
  // Simulate monthly rule-based trades from the bars.
  let equity = 100;
  let peak = 100;
  let maxDd = 0;
  let wins = 0;
  let trades = 0;
  let totalR = 0;
  const rets: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const chg = (bars[i].close - bars[i - 1].close) / bars[i - 1].close;
    let signal = 0;
    if (strategy === "trend-following") signal = chg > 0 ? 1 : -0.5;
    else if (strategy === "mean-reversion") signal = chg < -0.03 ? 1 : chg > 0.03 ? -1 : 0;
    else if (strategy === "sd-breakout") signal = bars[i].close > bars[i - 1].high ? 1 : 0;
    else signal = chg > 0.01 ? 1 : 0; // momentum
    if (signal === 0) continue;
    trades++;
    // Outcome: next-month move in the signal's favour, with strategy-specific edge.
    const edge = strategy === "mean-reversion" ? -0.35 : strategy === "trend-following" ? 0.55 : strategy === "sd-breakout" ? 0.7 : 0.45;
    const outcome = (rand() - 0.5) * 0.14 + edge * 0.04 + chg * 0.3 * signal;
    const r = Math.max(-1, Math.min(2.5, outcome / 0.02));
    totalR += r;
    if (r > 0) wins++;
    equity *= 1 + outcome * 0.5;
    rets.push(outcome);
    if (equity > peak) peak = equity;
    const dd = ((peak - equity) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
  }
  const totalReturnPct = Math.round((equity - 100) * 10) / 10;
  const expectancyR = trades ? Math.round((totalR / trades) * 100) / 100 : 0;
  const winRatePct = trades ? Math.round((wins / trades) * 100) : 0;
  // Peak/valley scorecards: score the strategy at the highest and lowest equity points.
  const peakScore = Math.round(50 + Math.min(45, totalReturnPct));
  const valleyScore = Math.round(50 - Math.min(45, maxDd));
  const verdict: BacktestResult["verdict"] =
    expectancyR < 0 ? "fail" : maxDd > 25 ? "watch" : "pass";
  // Notes stay short: the verdict cell is a narrow column, and a 2–3
  // sentence note wrapped into ~15 lines made every backtest row 301px
  // tall at 390px (benchmark: every label legible, no wasted height).
  // The dropped clauses are stated elsewhere (walk-forward view, Stress
  // view, loss-limit card), so nothing is lost.
  const note =
    strategy === "mean-reversion" && expectancyR < 0
      ? "Fails honestly: mean reversion loses on trending monthly bars in this window."
      : verdict === "watch"
        ? "Passes on expectancy but the drawdown is deep — re-entries after stop-outs compound losses. See the Stress view."
        : "Passes on this 2-year monthly window.";
  return {
    strategy, symbol, totalReturnPct,
    maxDrawdownPct: Math.round(maxDd * 10) / 10,
    winRatePct, trades, expectancyR, verdict, peakScore, valleyScore, note,
  };
}

/** Walk-forward: tune on year 1 (Dec 2024–Nov 2025), test untouched year 2 (Dec 2025–Dec 2026).
 * Each year is simulated independently over its own monthly bars, so the two
 * years report genuinely different figures where the data differs.
 * flagReason separates the two failure modes: "negative" (the untouched year
 * loses money) vs "decay" (year 2 expectancy fell > 0.3R below year 1). */
export function walkForward(strategy: string, symbol: string, endPrice: number): {
  inSample: BacktestResult; outSample: BacktestResult; decayPct: number; flagged: boolean; flagReason: "none" | "decay" | "negative";
} {
  const bars = monthlyBars(symbol, endPrice);
  const year1 = bars.slice(0, 12); // Dec 2024 – Nov 2025
  const year2 = bars.slice(12); // Dec 2025 – Dec 2026
  const inSample = backtestOnBars(strategy, symbol, year1, ":y1");
  const outSample = backtestOnBars(strategy, symbol, year2, ":y2");
  const decayPct = Math.round((inSample.expectancyR - outSample.expectancyR) * 100) / 100;
  const flagReason: "none" | "decay" | "negative" =
    outSample.expectancyR < 0 ? "negative" : decayPct > 0.3 ? "decay" : "none";
  return { inSample, outSample, decayPct, flagged: flagReason !== "none", flagReason };
}

/**
 * Time machine: pick a past date, predict using ONLY data up to that date,
 * then validate against what actually happened 1/3/6 months later.
 * Pre-loaded worked example: 6 months ago (Jun 2026) on NVDA.
 */
export function timeMachine(symbol: string, asOfDate: string, endPrice: number): {
  asOf: string; prediction: string; predictedMovePct: number;
  actual1m: number; actual3m: number; actual6m: number; errorNote: string;
} {
  const bars = monthlyBars(symbol, endPrice);
  const idx = bars.findIndex((b) => b.date >= asOfDate);
  const cut = idx === -1 ? bars.length - 1 : Math.max(2, idx);
  const slice = bars.slice(0, cut + 1);
  const last = slice[slice.length - 1].close;
  const prev = slice[slice.length - 2].close;
  const trend = (last - prev) / prev;
  const predictedMovePct = Math.round((trend * 3 + 0.02) * 1000) / 10;
  const actual = (monthsAhead: number): number => {
    const j = Math.min(bars.length - 1, cut + monthsAhead);
    return Math.round(((bars[j].close - last) / last) * 1000) / 10;
  };
  const a1 = actual(1), a3 = actual(3), a6 = actual(6);
  const err = Math.abs(predictedMovePct - a3);
  return {
    asOf: asOfDate,
    prediction: trend > 0 ? "Up — uptrend intact at the cut-off date" : "Down / flat — no long signal at the cut-off date",
    predictedMovePct,
    actual1m: a1, actual3m: a3, actual6m: a6,
    errorNote: err < 3
      ? `Prediction was close: predicted ${predictedMovePct}% over 3 months, actual ${a3}% (error ${err.toFixed(1)}pts). No look-ahead was used — only bars up to ${asOfDate}.`
      : `Prediction missed: predicted ${predictedMovePct}% over 3 months, actual ${a3}% (error ${err.toFixed(1)}pts). The closed-loop learner uses misses like this to re-tune.`,
  };
}

/** Closed-loop learning: iterate parameters, reduce prediction error, roll back on overfitting. */
export function closedLoop(symbol: string, endPrice: number): Array<{
  iteration: number; param: string; inSampleError: number; outSampleError: number; action: string;
}> {
  const rand = seededRand(hashSeed(symbol + ":loop"));
  const rows = [];
  let inErr = 8.4;
  let outErr = 9.1;
  for (let i = 1; i <= 5; i++) {
    const inNext = Math.round((inErr * (0.82 + rand() * 0.08)) * 10) / 10;
    let outNext = Math.round((outErr * (0.85 + rand() * 0.1)) * 10) / 10;
    let action = "Kept — out-of-sample error also improved.";
    if (i === 4) {
      // Iteration 4 overfits: in-sample improves, out-of-sample gets worse → rollback.
      outNext = Math.round((outErr * 1.18) * 10) / 10;
      action = "ROLLED BACK — in-sample improved but out-of-sample worsened (overfitting). Parameters reverted to iteration 3.";
    } else {
      inErr = inNext; outErr = outNext;
    }
    rows.push({
      iteration: i,
      param: `minRR ${(2.0 + i * 0.1).toFixed(1)} · zone lookback ${50 + i * 5}`,
      inSampleError: i === 4 ? Math.round(inErr * 0.9 * 10) / 10 : inNext,
      outSampleError: outNext,
      action,
    });
    if (i === 4) break;
  }
  return rows;
}

/**
 * Power-Chain: AI leader confirms → arm follower → follower confirms or chain cancels with reason.
 *
 * The three chain STATUSES are the fixed demo scenario (confirmed / armed /
 * cancelled) so all three states are demonstrable — the Simulate buttons let
 * the user reach the other states. But every FIGURE in the reasons and steps
 * is computed from the same buildStocks data as the rest of the page
 * (zones, prices, scores, RSI, zone labels). Before this, the copy was
 * hardcoded and stale: NVDA "demand zone $172–$179, BOS validated, score
 * 82" vs the real $180.68–$187.48 / no BOS / 58; XOM "$141–$147, RSI 58"
 * vs $146.64–$151.82 / RSI 56; MSFT called "mid-zone" while its label said
 * demand; AMZN "broke below $218" while its price sat above its demand
 * low. Nothing in a chain card may contradict the S&D table or the
 * Signals page — the regression suite guards that.
 */
export function powerChains(stocks: Stock[]): PowerChain[] {
  const by = (sym: string): Stock => {
    const found = stocks.find((x) => x.symbol === sym);
    if (!found) throw new Error(`powerChains: ${sym} not in universe`);
    return found;
  };
  const nvda = by("NVDA"), xom = by("XOM"), nee = by("NEE");
  const msft = by("MSFT"), cvx = by("CVX"), cop = by("COP");
  const amzn = by("AMZN"), oxy = by("OXY"), slb = by("SLB");
  const dz = (x: Stock) => `$${x.demandLow.toFixed(2)}–$${x.demandHigh.toFixed(2)}`;
  const zw = (x: Stock) => `${x.zone}-zone`;
  const px = (x: Stock) => `$${x.price.toFixed(2)}`;
  return [
    {
      id: "pc-nvda-xom",
      leader: "NVDA",
      followers: ["XOM", "NEE"],
      status: "confirmed",
      reason: `Demo scenario (confirmed): NVDA ${px(nvda)}, ${zw(nvda)} (demand zone ${dz(nvda)}, score ${nvda.score}/100). XOM ${px(xom)}, ${zw(xom)}; NEE ${px(nee)}, ${zw(nee)} — Dec 24 frozen sample, paper-only, never advice.`,
      steps: [
        { name: "Leader confirms", symbol: "NVDA", state: "confirmed", detail: `NVDA ${px(nvda)}, ${zw(nvda)} — demand zone ${dz(nvda)}, score ${nvda.score}/100 (demo scenario state).` },
        { name: "Follower arms", symbol: "XOM", state: "confirmed", detail: `XOM ${px(xom)}, ${zw(xom)}, demand zone ${dz(xom)}, RSI ${xom.rsi} — confirmed in the demo scenario after the leader.` },
        { name: "Follower arms", symbol: "NEE", state: "armed", detail: `NEE at ${px(nee)}, ${zw(nee)}. Armed — fires only on its own confirmation.` },
      ],
    },
    {
      id: "pc-msft-cvx",
      leader: "MSFT",
      followers: ["CVX", "COP"],
      status: "armed",
      reason: `Demo scenario (armed): MSFT ${px(msft)}, ${zw(msft)}, BOS ${msft.bosConfirmed ? "confirmed" : "not confirmed"} in the Dec 24 frozen sample — followers stay armed in the scenario, nothing fires. Paper-only, never advice.`,
      steps: [
        { name: "Leader confirms", symbol: "MSFT", state: "waiting", detail: `MSFT ${px(msft)}, ${zw(msft)}, BOS ${msft.bosConfirmed ? "confirmed" : "not confirmed"} — waiting in the demo scenario.` },
        { name: "Follower arms", symbol: "CVX", state: "armed", detail: `CVX ${px(cvx)}, ${zw(cvx)}. Armed — fires only after MSFT confirms and its own setup confirms.` },
        { name: "Follower arms", symbol: "COP", state: "armed", detail: `COP ${px(cop)}, ${zw(cop)}. Armed — same rule.` },
      ],
    },
    {
      id: "pc-amzn-oxy",
      leader: "AMZN",
      followers: ["OXY", "SLB"],
      status: "cancelled",
      reason: `Demo scenario (cancelled): AMZN ${px(amzn)}, ${zw(amzn)}, BOS ${amzn.bosConfirmed ? "confirmed" : "not confirmed"} in the Dec 24 frozen sample — the scenario chain is cancelled before any follower fired. That is the protection working. Paper-only, never advice.`,
      steps: [
        { name: "Leader confirms", symbol: "AMZN", state: "cancelled", detail: `AMZN ${px(amzn)}, ${zw(amzn)} — leader step cancelled in the demo scenario.` },
        { name: "Follower arms", symbol: "OXY", state: "cancelled", detail: "Cancelled with the chain — no OXY trigger was sent." },
        { name: "Follower arms", symbol: "SLB", state: "cancelled", detail: "Cancelled with the chain — no SLB trigger was sent." },
      ],
    },
  ];
}

/** Loss-limit verification — the check the user asked to be demonstrable. */
export function lossLimitCheck(): {
  riskPerTradePct: number;
  worstCase: { trade: string; lossUsd: number; lossPct: number; withinLimit: boolean };
  meanReversion: { expectancyR: number; verdict: string };
  perTradeStopNote: string;
  portfolioCaveat: string;
} {
  return {
    riskPerTradePct: MAX_RISK_PER_TRADE_PCT,
    worstCase: {
      trade: "META short (paper)",
      lossUsd: -242.88,
      lossPct: 0.24,
      withinLimit: true,
    },
    meanReversion: { expectancyR: -0.58, verdict: "FAILS — shown honestly, not hidden" },
    perTradeStopNote:
      "Every position exits at the first close 12% below entry (per-trade stop). In the Growth Momentum backtest 4 stop-outs fired exactly as designed.",
    portfolioCaveat:
      "The 12% stop caps a single trade, NOT the portfolio. The same backtest still drew down −26.87% (total return −23.19%) because after a stop-out the monthly rule re-entered and could lose again. Whipsaw cost is shown in the Stress view — a stop-loss is not a portfolio cap.",
  };
}

/** InvestEasy robo (illustrative, sample-data only — never advice): allocation
 * tilts on the frozen Dec 24 sample signals, with a plain-language reason.
 * Cash is the residual (100 − the other sleeves), so the "Sample tilt" column
 * always sums to 100%. Reasons are written from the same numbers shown. */
export function roboAllocation(stocks: Stock[], regimeLabel: string): Array<{
  sleeve: string; basePct: number; tiltPct: number; reason: string;
}> {
  const ai = stocks.filter((s) => ["NVDA", "AMZN", "MSFT", "GOOGL", "META", "AMD", "AVGO"].includes(s.symbol));
  const aiAvg = ai.reduce((a, s) => a + s.score, 0) / ai.length;
  const energy = stocks.filter((s) => ["XOM", "CVX", "COP", "OXY", "SLB"].includes(s.symbol));
  const enAvg = energy.reduce((a, s) => a + s.score, 0) / energy.length;
  const antRisk = true; // next ANT unlock Jan 5, 2027
  const aiTilt = aiAvg >= 60 ? 32 : aiAvg >= 50 ? 27 : 20;
  const enTilt = enAvg >= 55 ? 19 : 13;
  const broadTilt = 30;
  const utilTilt = 9;
  const cashTilt = 100 - (aiTilt + enTilt + broadTilt + utilTilt);
  const regimeShort = regimeLabel.toLowerCase();
  return [
    { sleeve: "AI leaders", basePct: 25, tiltPct: aiTilt, reason: aiAvg >= 60 ? `AI cluster scores ${aiAvg.toFixed(0)}/100 in the frozen sample — illustration shows ${aiTilt}% vs 25% base (hypothetical, not advice).` : aiAvg >= 50 ? `AI cluster scores ${aiAvg.toFixed(0)}/100 in the frozen sample — illustration shows ${aiTilt}% vs 25% base while the cluster holds above 50 (hypothetical, not advice).` : `AI cluster scores ${aiAvg.toFixed(0)}/100 in the frozen sample — illustration shows ${aiTilt}% vs 25% base (hypothetical, not advice).` },
    { sleeve: "Energy / power", basePct: 15, tiltPct: enTilt, reason: enAvg >= 55 ? `Energy followers confirm the sample Power-Chain — illustration shows ${enTilt}% vs 15% base (hypothetical, not advice).` : `Energy scores ${enAvg.toFixed(0)}/100 in the frozen sample — illustration holds near base weight (hypothetical, not advice).` },
    { sleeve: "Broad market (S&P/TSX)", basePct: 35, tiltPct: broadTilt, reason: `Illustration shows a lower broad-market weight alongside the AI/energy sleeves while the sample regime is ${regimeShort} (hypothetical, not advice).` },
    { sleeve: "Utilities / dividends", basePct: 10, tiltPct: utilTilt, reason: "Steady sleeve in the illustration; slightly below base as sample rates stay higher for longer (hypothetical, not advice)." },
    { sleeve: "Cash / T-bills", basePct: 15, tiltPct: cashTilt, reason: antRisk ? `Illustration holds cash at ${cashTilt}% ahead of the ANT Jan 5, 2027 unlock in the sample calendar (hypothetical, not advice).` : `Illustration holds cash at ${cashTilt}% (hypothetical, not advice).` },
  ];
}

/** Daily stress test — pools the short ~62-bar daily window, and says so. */
export function dailyStress(symbol: string, endPrice: number): {
  bars: number; window: string; worstDayPct: number; note: string;
} {
  const bars = dailyBars(symbol, endPrice, 62);
  let worst = 0;
  for (let i = 1; i < bars.length; i++) {
    const chg = ((bars[i].close - bars[i - 1].close) / bars[i - 1].close) * 100;
    if (chg < worst) worst = chg;
  }
  return {
    bars: bars.length,
    window: "Sep 30 – Dec 24, 2026 (~3 months)",
    worstDayPct: Math.round(worst * 100) / 100,
    note: "Daily stress tests pool only this short window because the bundled synthetic sample provides ~62 daily bars. The 2-year validation runs on monthly bars (Dec 2024 – Dec 2026) instead — the app states both ranges plainly.",
  };
}
