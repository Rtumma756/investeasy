/**
 * InvestEasy "Genie" — a floating helper built on the app's own data.
 *
 * Client-side only: keyword/intent matching over a fixed knowledge base
 * in English only. No API key, no backend call, no cost, no LLM — Genie
 * answers (spoken, in Talk mode) from the app's sample/paper state (stocks, signals, Top 500 sample ranking,
 * paper account, robo allocation, Power-Chain, backtests, calendar) and
 * from fixed guidance text about how each feature works.
 *
 * Ported from the IndiaInvest Genie pattern, adapted to this app:
 *  - US + Canadian stocks, dollars, TFSA/RRSP accounts.
 *  - InvestEasy has NO Compare view and NO news feed — Genie says so
 *    plainly instead of inventing a comparison or a news reason.
 *  - The bundled data is a fixed synthetic sample regenerated for Dec 24, 2026, not real quotes and not a live
 *    quote feed — Genie always states the as-of date and never claims
 *    real-time prices.
 *  - Backtests: daily bars cover only ~62 bars (~3 months); the 2-year
 *    validation runs on monthly bars (Dec 2024 – Dec 2026). Genie states
 *    that limit plainly and never implies deeper daily history.
 *
 * Compliance: answers that touch suggestions always carry the short
 * disclaimer. Signals are screening results, never recommendations.
 * Genie never invents values: when the data is missing it says so.
 */
import { BROKER_GUIDE } from "./data";
import { sampleAgeDays, sampleAgeLabel, staleSampleBadge } from "./sample-age";
import type {
  BacktestResult,
  CalendarEvent,
  GttOrder,
  JournalEntry,
  Position,
  PowerChain,
  Signal,
  Stock,
} from "./types";

export interface RoboSleeve {
  sleeve: string;
  basePct: number;
  tiltPct: number;
  reason: string;
}

export interface LossCheck {
  riskPerTradePct: number;
  worstCase: { trade: string; lossUsd: number; lossPct: number; withinLimit: boolean };
  meanReversion: { expectancyR: number; verdict: string };
  perTradeStopNote: string;
  portfolioCaveat: string;
}

export interface GenieContext {
  stocks: Stock[];
  signals: Signal[];
  loading: boolean;
  dataAsOf: string;
  regimeLabel: string;
  regimeDetail: string;
  uptrendPct: number;
  minRR: number;
  watchlist: string[];
  holdings: Position[];
  paperCash: number;
  paperPositions: Position[];
  accountValue: number;
  gtts: GttOrder[];
  journal: JournalEntry[];
  robo: RoboSleeve[];
  chains: PowerChain[];
  calendar: CalendarEvent[];
  lossCheck: LossCheck;
  ruleExample: string;
  backtest: (strategy: string, symbol: string) => BacktestResult;
  walkForward: (strategy: string, symbol: string) => {
    inSample: BacktestResult;
    outSample: BacktestResult;
    decayPct: number;
    flagged: boolean;
    flagReason: "none" | "decay" | "negative";
  };
  dailyStress: (symbol: string) => { bars: number; window: string; worstDayPct: number; note: string };
}

export const DISCLAIMER =
  "Signals only — not investment advice. Paper trading only; the app never places a live order.";

export const FREE_TIER_NOTE =
  "Live voice runs on Gemini's free tier — Google may use audio to improve its products. A paid plan (about $0.84/month) keeps it private.";
export const FREE_TIER_DETAILS =
  "The free tier costs nothing at your usage. The trade-off: Google may use your voice audio to improve its products. A paid Gemini plan costs about $0.84 a month at the same usage and does not use your audio to improve products. Nothing about the app changes — same Genie, same answers.";

export const GREETING =
  "Hello! I'm Genie, your voice helper for InvestEasy. Just speak — ask me about the Dec 24 sample screen, about a stock, the sample signals, paper trading, backtests or the robo illustration (not advice). What would you like to know?";

/* ---------------- Formatting (dollars, this app) ---------------- */

export function usd0(v: number): string {
  return `$${Math.round(v).toLocaleString("en-US")}`;
}
export function usd2(v: number): string {
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export function pct(v: number, digits = 1): string {
  return `${v >= 0 ? "+" : ""}${v.toFixed(digits)}%`;
}
export function changePct(s: Stock): number {
  return ((s.price - s.prevClose) / s.prevClose) * 100;
}
export function mcapB(v: number): string {
  return v >= 1000 ? `$${(v / 1000).toFixed(2)}T` : `$${v.toFixed(1)}B`;
}

/** Common English words that are also US tickers (ARE, LOW, NOW, SEE…).
 * A bare "ARE" still matches the stock; inside a longer question the
 * word is English, not a symbol — otherwise "What are the
 * fundamentals?" would answer about Alexandria Real Estate. */
const SYMBOL_STOPWORDS = new Set([
  "ARE", "ALL", "LOW", "NOW", "SEE", "ONE", "NEW", "DAY", "TOP", "BEST",
  "BUY", "SELL", "WHY", "HOW", "WHAT", "WHEN", "DOWN", "WITH", "FROM",
  "THAT", "THIS", "YOUR", "CAN", "HAS", "HAD", "WAS", "ITS", "OUT",
  "THE", "AND", "BUT", "FOR", "NOT", "YOU", "DID", "GET", "GOT", "BIG",
  "FAR", "FIT", "FUN", "GAP", "HOG", "ICE", "MAN", "PAY", "RUN", "SEA",
  "SKY", "SUN", "TAP", "IT", "IS", "IN", "ON", "OF", "TO", "BY", "AT",
]);

/** Find a stock the user is asking about — by symbol, or by a word in its name. */
export function findStock(text: string, stocks: Stock[]): Stock | null {
  const upper = text.toUpperCase();
  const tokens = upper.split(/[^A-Z0-9]+/).filter((t) => t.length >= 3);
  const singleToken = tokens.length === 1;
  for (const t of tokens) {
    if (!singleToken && SYMBOL_STOPWORDS.has(t)) continue;
    const hit = stocks.find((s) => s.symbol === t);
    if (hit) return hit;
  }
  const lower = text.toLowerCase();
  const qWords = new Set(lower.split(/[^a-z0-9]+/).filter(Boolean));
  const byName = stocks.find((s) => {
    const words = s.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
    return words.some((w) => qWords.has(w));
  });
  return byName ?? null;
}

function sectorStats(stocks: Stock[]): Array<{ sector: string; avgChange: number; up: number; total: number }> {
  const map = new Map<string, Stock[]>();
  for (const s of stocks) {
    const list = map.get(s.sector) ?? [];
    list.push(s);
    map.set(s.sector, list);
  }
  return [...map.entries()]
    .map(([sector, list]) => ({
      sector,
      avgChange: list.reduce((a, s) => a + changePct(s), 0) / list.length,
      up: list.filter((s) => changePct(s) > 0).length,
      total: list.length,
    }))
    .sort((a, b) => b.avgChange - a.avgChange);
}

function withDisclaimer(body: string): string {
  return `${body}\n\n${DISCLAIMER}`;
}

function dataLimit(): string {
  return `Data note: ${staleSampleBadge()} — figures are frozen at that date, not live quotes, and recomputing only re-runs the rules on that same bundled sample (never a fresh fetch). Daily history covers only about 62 bars (roughly 3 months); the 2-year validation runs on monthly bars (Dec 2024 – Dec 2026).`;
}

/* ---------------- Contextual answers (from sample/paper app state) ---------------- */

function stockAnswer(stock: Stock, ctx: GenieContext): string {
  const sig = ctx.signals.find((s) => s.symbol === stock.symbol);
  const held = ctx.holdings.find((h) => h.symbol === stock.symbol);
  const paper = ctx.paperPositions.find((p) => p.symbol === stock.symbol);
  const watched = ctx.watchlist.includes(stock.symbol);
  const sigPart = sig
    ? ` It is also one of the Dec 24 sample signals (frozen, not advice): entry ${usd2(sig.entry)}, stop ${usd2(sig.stop)}, target ${usd2(sig.target)} (R:R ${sig.rr.toFixed(1)}). ${sig.reason} Caution: ${sig.caution}`
    : "";
  const flags = [
    held ? `Held in the demo portfolio (${held.account})` : "",
    paper ? `Open paper position (${paper.account})` : "",
    watched ? "On your watchlist" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const body =
    `${stock.name} (${stock.symbol}, ${stock.sector}, ${stock.country === "CA" ? "Canada" : "US"}) — ${usd2(stock.price)}, ${pct(changePct(stock), 2)} vs prev close in the Dec 24 sample (prev close ${usd2(stock.prevClose)}). ` +
    `Score ${stock.score}/100 (momentum ${stock.momentum}, value ${stock.value}, quality ${stock.quality}, supply/demand setup ${stock.sdSetup}). ` +
    `Trend: ${stock.trend}. RSI ${Math.round(stock.rsi)}. Beta ${stock.beta}. Price is in the ${stock.zone} zone — demand ${usd2(stock.demandLow)}–${usd2(stock.demandHigh)}, supply ${usd2(stock.supplyLow)}–${usd2(stock.supplyHigh)}. ` +
    `Dividend yield ${stock.divYield ? `${stock.divYield.toFixed(1)}%` : "—"}, market cap ${mcapB(stock.marketCapB)}.${sigPart}` +
    (flags ? `\n${flags}.` : "") +
    `\n${dataLimit()}`;
  return withDisclaimer(body);
}

function whyDownAnswer(stock: Stock, ctx: GenieContext): string {
  const chg = changePct(stock);
  if (chg >= 0) {
    return withDisclaimer(
      `${stock.symbol} is not down in the Dec 24 sample — it is ${pct(chg, 2)} at ${usd2(stock.price)} (prev close ${usd2(stock.prevClose)}). ` +
        `Score ${stock.score}/100, trend ${stock.trend}, RSI ${Math.round(stock.rsi)}, in the ${stock.zone} zone.\n${dataLimit()}`,
    );
  }
  const stats = sectorStats(ctx.stocks);
  const sector = stats.find((s) => s.sector === stock.sector);
  const sectorPart = sector
    ? ` Its sector, ${stock.sector}, averages ${pct(sector.avgChange, 1)} in the Dec 24 sample (${sector.up} of ${sector.total} stocks up) — ${sector.avgChange < 0 ? "so the sector is down with it, not just this stock" : "so this stock is falling while its sector holds up"}.`
    : "";
  const events = ctx.calendar.filter(
    (e) => e.title.toUpperCase().includes(stock.symbol) || e.detail.toUpperCase().includes(stock.symbol),
  );
  const eventPart = events.length
    ? ` Calendar items that touch ${stock.symbol}: ${events.map((e) => `${e.date} — ${e.title} (${e.detail})`).join("; ")}.`
    : "";
  const antPart =
    stock.symbol === "ANT"
      ? " ANT also carries a known supply event: the first lock-up unlock elapsed Dec 15, 2026 (303M shares, before this sample); the next tranche lands Jan 5, 2027 — the app flags that as supply risk into the date."
      : "";
  const sig = ctx.signals.find((s) => s.symbol === stock.symbol);
  const sigPart = sig
    ? ` It is still one of the Dec 24 sample signals (frozen snapshot, not advice) (entry ${usd2(sig.entry)}, stop ${usd2(sig.stop)}, target ${usd2(sig.target)}) — a down day can be the pullback into the demand zone the setup wants, but the stop below the zone is what cancels the idea.`
    : ` It is not one of the Dec 24 sample signals. Trend ${stock.trend}, RSI ${Math.round(stock.rsi)}, price in the ${stock.zone} zone (demand ${usd2(stock.demandLow)}–${usd2(stock.demandHigh)}).`;
  return withDisclaimer(
    `${stock.symbol} is down ${pct(chg, 2)} in the Dec 24 sample (${usd2(stock.prevClose)} → ${usd2(stock.price)}).${sectorPart}${eventPart}${antPart}${sigPart}\n` +
      `InvestEasy has no news feed, so I can't give you the news reason for the move — nothing in the app's own data explains it beyond the figures above. If the drop has no calendar item or sector move behind it, the honest answer is that this app doesn't know why.\n${dataLimit()}`,
  );
}

function todayAnswer(ctx: GenieContext): string {
  if (ctx.loading || !ctx.stocks.length) {
    return "The market data is still loading — give it a few seconds, then ask me again and I'll read out the Dec 24 sample picture.";
  }
  const stats = sectorStats(ctx.stocks);
  const top = ctx.signals.slice(0, 3);
  const leaders = stats.slice(0, 2).map((s) => `${s.sector} ${pct(s.avgChange, 1)}`).join(", ") || "—";
  const laggards = stats.slice(-2).reverse().map((s) => `${s.sector} ${pct(s.avgChange, 1)}`).join(", ") || "—";
  const avgScore = Math.round(ctx.stocks.reduce((a, s) => a + s.score, 0) / ctx.stocks.length);
  const body =
    `Here's the sample picture (frozen snapshot as of ${ctx.dataAsOf} — not today, not advice). Market: ${ctx.regimeLabel}. ${ctx.uptrendPct}% of the 500 stocks are in an uptrend; average score ${avgScore}/100. ` +
    (top.length
      ? `Highest-scored sample setups (frozen, never advice): ${top.map((s) => `${s.symbol} ${s.score}`).join(", ")}. `
      : `No sample setup cleared the R:R ${ctx.minRR} bar in the Dec 24 snapshot. `) +
    `Strongest sectors: ${leaders}. Weakest: ${laggards}. ` +
    `Watch: ANT's next lock-up unlock is Jan 5, 2027 (303M shares; the first tranche elapsed Dec 15, 2026) — the app treats it as supply risk into the date.\n${dataLimit()}`;
  return withDisclaimer(body);
}

function suggestAnswer(ctx: GenieContext): string {
  if (ctx.loading || !ctx.stocks.length) {
    return "The sample data is still loading — ask me again in a few seconds and I'll read out the highest-scored frozen sample setups (never advice).";
  }
  const top = ctx.signals.slice(0, 3);
  if (!top.length) {
    return withDisclaimer(
      `No sample setup cleared the R:R ${ctx.minRR} bar in the Dec 24 snapshot — the screen found nothing that passes every check. That is an honest empty state, not a missing page. Try the Top 500 Sample Ranking to see the highest-scored stocks in the frozen sample anyway.`,
    );
  }
  const lines = top.map(
    (s) =>
      `${s.symbol} — score ${s.score}, entry ${usd2(s.entry)}, stop ${usd2(s.stop)}, target ${usd2(s.target)} (R:R ${s.rr.toFixed(1)}). ${s.linkageNote}`,
  );
  const watchNote = ctx.watchlist.length
    ? `Your watchlist right now: ${ctx.watchlist.join(", ")}.`
    : "Your watchlist is empty — tap Watch on any stock row to follow it.";
  return withDisclaimer(
    [`The screen's highest-scored sample setups in the Dec 24 snapshot (frozen, not advice) are:`, ...lines, watchNote, dataLimit()].join("\n"),
  );
}

function paperAnswer(ctx: GenieContext): string {
  const posLines = ctx.paperPositions.map((p) => {
    const stock = ctx.stocks.find((s) => s.symbol === p.symbol);
    const price = stock?.price ?? 0;
    const value = p.shares * price;
    const pnl = p.shares * (price - p.avgCost);
    return `${p.symbol} — ${p.shares.toFixed(4)} shares in ${p.account}, avg cost ${usd2(p.avgCost)}, frozen sample price ${usd2(price)}, sample-priced value ${usd2(value)}, P&L ${pnl >= 0 ? "+" : ""}${usd2(pnl)}.`;
  });
  const body =
    `Paper trading uses a virtual $100,000 — no real money, no broker, no live orders. ` +
    `Your paper account at frozen sample prices: cash ${usd2(ctx.paperCash)}, ${ctx.paperPositions.length} open paper position${ctx.paperPositions.length === 1 ? "" : "s"}, total account value ${usd2(ctx.accountValue)}. ` +
    (posLines.length ? `\n${posLines.join("\n")}` : `\nNo open paper positions yet — open Paper Trading, pick a stock, choose an amount and buy.`) +
    (ctx.gtts.length
      ? `\nStanding GTT triggers: ${ctx.gtts.map((g) => `${g.symbol} fires at ${usd2(g.trigger)}, then target ${usd2(g.target)} / stop ${usd2(g.stop)} (${g.status})`).join("; ")}.`
      : `\nNo standing GTT triggers right now.`) +
    `\nThe demo holdings (NVDA in TFSA, MSFT in RRSP, and others) are a separate sample portfolio shown on the Portfolio page — paper positions you open are yours, saved in this browser only. Use Reset on the Paper Trading page to start over with $100,000 again.`;
  return withDisclaimer(body);
}

function backtestAnswer(stock: Stock | null, strategy: string, ctx: GenieContext): string {
  const sym = stock?.symbol ?? "NVDA";
  const s = stock ?? ctx.stocks.find((x) => x.symbol === sym);
  const price = s?.price ?? 0;
  const r = ctx.backtest(strategy, sym);
  const wf = ctx.walkForward(strategy, sym);
  const stress = ctx.dailyStress(sym);
  const body =
    `Backtest — ${strategy} on ${sym} (${s?.name ?? sym}, price ${usd2(price)}). ` +
    `2-year monthly window (Dec 2024 – Dec 2026): total return ${pct(r.totalReturnPct)}, max drawdown ${r.maxDrawdownPct}%, win rate ${r.winRatePct}%, ${r.trades} trades, expectancy ${r.expectancyR}R. Verdict: ${r.verdict}. ${r.note} ` +
    `Walk-forward check: year 1 (tuned) ${wf.inSample.expectancyR}R, year 2 (untouched) ${wf.outSample.expectancyR}R${wf.flagged ? ` — flagged (${wf.flagReason === "negative" ? "the untouched year loses money" : "expectancy decayed more than 0.3R"})` : " — no decay flag"}. ` +
    `Daily stress on the same stock uses only ${stress.bars} daily bars (${stress.window}); worst day ${stress.worstDayPct}%. ` +
    `Honest data-depth limit: the bundled synthetic sample provides only about 62 daily bars — roughly 3 months — so there is no deeper daily history to test against. The 2-year validation runs on monthly bars instead. Past paper results never promise future results.`;
  return withDisclaimer(body);
}

/* ---------------- Knowledge base ---------------- */

type AnswerFn = (ctx: GenieContext) => string;
interface Intent {
  id: string;
  keywords: string[];
  answer: AnswerFn | string;
}

function fixed(text: string): AnswerFn {
  return () => text;
}

const INTENTS: Intent[] = [
  {
    id: "greeting",
    keywords: ["hello", "hi", "hey", "good morning", "good afternoon", "good evening"],
    answer: fixed(
      "Hello! I'm Genie, your helper for InvestEasy. Ask me how to use any part of the app — Top 20 sample screen, Top 500 sample ranking, supply & demand (sample), Power-Chain (sample), backtesting, paper trading, GTT triggers, robo illustration (not advice) — or ask about the Dec 24 sample picture. What would you like to know?",
    ),
  },
  {
    id: "today",
    keywords: ["today", "look at", "what should i", "what to look", "what to do today", "market today", "market outlook"],
    answer: todayAnswer,
  },
  {
    id: "suggest",
    keywords: ["suggest", "recommend", "what should i buy", "which stock", "best stock", "should i invest", "pick one", "top signals", "show me the top"],
    answer: suggestAnswer,
  },
  {
    id: "signals",
    keywords: ["signal", "signals", "top 20", "buy signal", "buy signals", "setup", "setups"],
    answer: (ctx) =>
      withDisclaimer(
        `Sample Signals lists the setups the screen found in the bundled Dec 24, 2026 snapshot — ${ctx.signals.length} in that frozen sample, not today and not advice. Each signal shows its sample entry price, stop-loss, target and risk-to-reward — the app only shows setups with R:R of ${ctx.minRR} or more (the default minimum; change it in the supply & demand settings). It also shows why it flagged the stock and any caution flags, like an overbought RSI or a downtrend. A signal is a screening result, not a buy order or recommendation — the app never places a live order. ${ctx.signals.filter((s) => s.linkage === "confirmed").length} are Power-Chain confirmed, ${ctx.signals.filter((s) => s.linkage === "armed").length} armed, the rest standalone.`,
      ),
  },
  {
    id: "zones",
    keywords: ["demand", "supply", "zone", "zones"],
    answer: (ctx) =>
      withDisclaimer(
        "Supply and demand zones are price ranges where buyers or sellers were strong before. A demand zone is a range near recent lows where buyers stepped in — the app looks for entries there. A supply zone is a range near recent highs where sellers stepped in — price often struggles there. On each stock you will see its demand zone, supply zone, and which zone the sample price sits in: demand, mid, or supply. A paper setup in a demand zone with a stop below it is the app's core sample setup — never advice, and every signal needs a break of structure (BOS) to confirm the zone is valid. The default minimum risk:reward is 2.5 and the default max risk is 1% of the account per trade.",
      ),
  },
  {
    id: "compare",
    keywords: ["compare", "comparison", "versus", "side by side"],
    answer: (ctx) =>
      withDisclaimer(
        "InvestEasy does not have a Compare view — there is no side-by-side table like some other apps have, so I won't pretend there is. To weigh names against each other, use the Top 500 Sample Ranking: it lists the whole frozen 500-stock sample universe by composite score, searchable and sortable by any column (score, price, RSI, trend). The composite score is momentum 30% + value 20% + quality 20% + supply/demand setup 30%. Tap Watch on the rows you are weighing, and your watchlist keeps them together on the Top 20 Sample Screen page. Ask me about a stock by name or symbol and I'll read out its full score breakdown so you can compare the numbers directly.",
      ),
  },
  {
    id: "fundamentals",
    keywords: ["fundamental", "fundamentals", "p/e", "pe ratio", "earnings", "revenue", "dividend", "market cap", "beta", "valuation"],
    answer: (ctx) =>
      withDisclaimer(
        "For any stock, ask me about it by name or symbol and I'll read out what this app holds: price and day change, composite score with its four parts (momentum, value, quality, supply/demand setup), trend, RSI, beta, dividend yield and market cap in $B. What the app does NOT hold: P/E, earnings, revenue and other company financials — this app's data has no P/E or earnings fields, so I won't quote them. If you need P/E or earnings, check the company's filings or your broker — the app says 'not available' rather than guessing.",
      ),
  },
  {
    id: "sectors",
    keywords: ["sector", "sectors", "industry"],
    answer: (ctx) => {
      const stats = sectorStats(ctx.stocks);
      const top = stats.slice(0, 2).map((s) => `${s.sector} ${pct(s.avgChange, 1)}`).join(", ");
      const bottom = stats.slice(-2).reverse().map((s) => `${s.sector} ${pct(s.avgChange, 1)}`).join(", ");
      return withDisclaimer(
        `The app groups its 500 stocks into 12 groups — 11 US sectors plus Canada (TSX names). In the Dec 24 sample the strongest are ${top}; the weakest are ${bottom}. Sectors help you see whether a move is one stock's story or the whole sector moving. The Linkage & Power-Chain page shows how the AI leaders link to the energy followers.`,
      );
    },
  },
  {
    id: "backtest",
    keywords: ["backtest", "back test", "backtesting", "history test", "walk-forward", "walk forward", "time machine"],
    answer: (ctx) =>
      withDisclaimer(
        "Backtesting checks a strategy against bundled synthetic sample bars (not real past prices). Pick a stock and a strategy (trend-following, mean-reversion, sd-breakout or momentum) on the Backtest page, and the app runs it over 2 years of monthly bars (Dec 2024 – Dec 2026) and shows total return, maximum drawdown, win rate, number of trades, expectancy and a pass / watch / fail verdict. It also has a walk-forward check (tune on year 1, test on the untouched year 2), a time machine that predicts from a past date using only data up to that date, and a closed-loop learner that re-tunes and rolls back when it overfits. Honest limit: the bundled synthetic sample provides only about 62 daily bars — roughly 3 months — so daily backtests can't go deeper; the 2-year validation runs on monthly bars instead. Past results never promise future results. Ask me 'backtest NVDA' and I'll run the numbers for that stock.",
      ),
  },
  {
    id: "paper",
    keywords: ["paper trading", "paper trade", "virtual", "practice", "practice trading", "paper account", "my paper", "my positions", "my portfolio"],
    answer: paperAnswer,
  },
  {
    id: "portfolio",
    keywords: ["portfolio", "holdings", "my holdings", "positions"],
    answer: (ctx) => {
      const rows = ctx.holdings.map((h) => {
        const price = ctx.stocks.find((s) => s.symbol === h.symbol)?.price ?? 0;
        const value = h.shares * price;
        const pnl = h.shares * (price - h.avgCost);
        return `${h.symbol} — ${h.shares} shares in ${h.account}, avg cost ${usd2(h.avgCost)}, frozen sample price ${usd2(price)}, sample-priced value ${usd2(value)}, P&L ${pnl >= 0 ? "+" : ""}${usd2(pnl)}.`;
      });
      return withDisclaimer(
        `The Portfolio page shows the demo holdings plus any paper positions you open. Demo holdings:\n${rows.join("\n")}\n` +
          `Your paper account separately holds ${usd2(ctx.paperCash)} cash and ${ctx.paperPositions.length} open paper position${ctx.paperPositions.length === 1 ? "" : "s"}. ` +
          `The donut on the Portfolio page breaks holdings down by account — TFSA, RRSP, Non-registered and IRA. These are sample holdings for the demo, not a live brokerage account.`,
      );
    },
  },
  {
    id: "tfsa",
    keywords: ["tfsa", "rrsp", "registered", "tax-free", "tax free", "retirement account", "ira"],
    answer: (ctx) =>
      withDisclaimer(
        "InvestEasy tracks four account types for every buy and holding: TFSA, RRSP, Non-registered and IRA. When you paper-buy, you pick the account — for example the demo holds NVDA in a TFSA and MSFT in an RRSP. A TFSA grows tax-free in Canada; an RRSP defers tax until withdrawal. This app does not track your contribution room, your tax situation or your real accounts — it only labels where a paper position sits, so the portfolio-by-account view matches how you'd actually hold things. For room limits and tax, check your CRA account or your broker.",
      ),
  },
  {
    id: "gtt",
    keywords: ["gtt", "good till triggered", "trigger order", "standing trigger", "standing order"],
    answer: (ctx) =>
      withDisclaimer(
        `A GTT (Good Till Triggered) order is an instruction that waits for a price. In Paper Trading, set a symbol, a trigger price, a target and a stop, and arm it — when the price touches your trigger, the paper trade fires and exits at target or stop, whichever comes first (OCO). It stands for up to 1 year. ${ctx.gtts.length ? `You have ${ctx.gtts.length} standing right now: ${ctx.gtts.map((g) => `${g.symbol} at ${usd2(g.trigger)}`).join(", ")}.` : "You have none standing right now."} This is paper-only; it never places a real order.`,
      ),
  },
  {
    id: "robo",
    keywords: ["robo", "robo mode", "invest easy robo", "allocation", "tilt", "rebalance"],
    answer: (ctx) => {
      const lines = ctx.robo.map((s) => `${s.sleeve}: ${s.basePct}% → ${s.tiltPct}%. ${s.reason}`);
      return withDisclaimer(
        `The Robo Illustration shows a hypothetical allocation derived from the frozen Dec 24 sample signals (${staleSampleBadge()}) — not a recommendation, never advice, and it never buys or sells anything itself; it just shows the illustration. The sleeves always sum to 100% (cash is the residual):\n${lines.join("\n")}\nSample regime: ${ctx.regimeLabel}.`,
      );
    },
  },
  {
    id: "chain",
    keywords: ["power-chain", "power chain", "linkage", "linked", "chain", "ai leader", "energy follower"],
    answer: (ctx) => {
      const lines = ctx.chains.map(
        (c) => `${c.leader} → ${c.followers.join(", ")}: ${c.status}. ${c.reason}`,
      );
      return withDisclaimer(
        `Power-Chain links an AI leader to energy followers: when the leader confirms in the sample, the followers are armed (paper-only) — and only fire if they confirm too. If the leader fails, the chain cancels and says why. In the frozen sample (${staleSampleBadge()}):\n${lines.join("\n")}\nYou can simulate a leader confirming or failing on the Linkage page — the simulation rewrites the chain's badge until you reset it, and it never places a live order.`,
      );
    },
  },
  {
    id: "calendar",
    keywords: ["calendar", "earnings", "unlock", "upcoming", "what's coming", "what is coming", "cpi", "fomc", "events"],
    answer: (ctx) => {
      const upcoming = [...ctx.calendar]
        .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
        .slice(0, 4);
      return withDisclaimer(
        `Bundled sample calendar items (sample frozen ${staleSampleBadge()}; dates as listed):\n${upcoming.map((e) => `${e.date} — ${e.title} (${e.impact} impact). ${e.detail}`).join("\n")}\n` +
          `The first ANT lock-up unlock elapsed Dec 15, 2026 (303M shares, before this Dec 24 sample); the next tranches are Jan 5 and Jan 19, 2027 — the calendar sizes each unlock as a share count, and the sample ranking treats ANT as high-supply-risk into the Jan 5 date.`,
      );
    },
  },
  {
    id: "screen",
    keywords: ["rule builder", "rule", "screen builder", "custom screen", "screen", "screening", "top 500", "ranking", "rank"],
    answer: (ctx) =>
      withDisclaimer(
        `Screening here has two tools. The Top 500 Sample Ranking lists the whole frozen sample universe by composite score — searchable, sortable by any column, 50 rows per page. The Rule Builder (Paper Trading page, "New rule" button) builds your own screen without code: pick a WHEN, an AND and a THEN — your current example is "${ctx.ruleExample}". ` +
          `The composite score itself is momentum 30% + value 20% + quality 20% + supply/demand setup 30%, and a signal needs score 45 or higher, a demand zone, no downtrend, and R:R of ${ctx.minRR} or more. Ask me about a stock and I'll read its score breakdown.`,
      ),
  },
  {
    id: "watchlist",
    keywords: ["watchlist", "watch list", "follow", "track a stock"],
    answer: (ctx) =>
      withDisclaimer(
        `Your watchlist right now: ${ctx.watchlist.length ? ctx.watchlist.join(", ") : "empty"}. Tap Watch on any stock row (Top 20 Sample Screen, Top 500 Sample Ranking or Sample Signals) to add it, or Unwatch to remove it. Watched stocks get a ☆ badge on the Top 20 Sample Screen page so you can spot them. The watchlist is saved in this browser only.`,
      ),
  },
  {
    id: "risk",
    keywords: ["risk", "stop loss", "stop-loss", "drawdown", "loss limit", "1%", "risk management", "position size"],
    answer: (ctx) =>
      withDisclaimer(
        `The app's risk rules: risk at most 1% of the account on any one trade — on the $100,000 paper account that is $1,000, and position size comes from the distance to the stop, not from a feeling. Every signal carries a stop below its demand zone. The loss-limit check proves the worst case: ${ctx.lossCheck.worstCase.trade} lost ${usd2(Math.abs(ctx.lossCheck.worstCase.lossUsd))} (${ctx.lossCheck.worstCase.lossPct}% of the account) — within the 1% limit. ` +
          `But be honest about what a stop does: ${ctx.lossCheck.portfolioCaveat} The mean-reversion backtest ${ctx.lossCheck.meanReversion.verdict.toLowerCase()} (expectancy ${ctx.lossCheck.meanReversion.expectancyR}R) — the app shows the failure rather than hiding it.`,
      ),
  },
  {
    id: "broker",
    keywords: ["broker", "where to buy", "which broker", "fidelity", "schwab", "wealthsimple", "questrade"],
    answer: () => {
      const lines = BROKER_GUIDE.slice(0, 5).map((b) => `${b.broker} — best for ${b.bestFor}. ${b.note}`);
      return withDisclaimer(
        `InvestEasy is not a broker and never places an order — it is the analysis layer on top. The Learn & Brokers page lists brokers to pair it with:\n${lines.join("\n")}\nCanadian note: Wealthsimple has $0 CAD/US stocks and TFSA/RRSP accounts but no screener or paper trading — that is what InvestEasy adds on top.`,
      );
    },
  },
  {
    id: "learn",
    keywords: ["learn", "lesson", "how does it work", "explain", "teach me", "supply and demand"],
    answer: () =>
      withDisclaimer(
        "The Learn page has eight short lessons with diagrams: supply and demand zones, break of structure, risk:reward (why 2.5 is the default), the 1% risk rule, walk-forward testing, what a lock-up unlock does, Power-Chain in one sentence, and why paper trading is the whole point. Ask me about any of those by name, or ask 'what is a demand zone' and I'll explain it here.",
      ),
  },
  {
    id: "limits",
    keywords: ["not do", "limit", "limitation", "disclaimer", "advice", "real order", "live order", "broker", "does it buy", "is this advice"],
    answer: () =>
      withDisclaimer(
        `What InvestEasy does NOT do: it is not a broker, it never places a live order, and it never gives investment advice. Everything is signals and paper trading only, with virtual money. The figures are a frozen bundled sample (${staleSampleBadge()}) — frozen, not live quotes; recomputing never fetches fresh data — and daily history covers only about 62 bars (roughly 3 months); the 2-year validation runs on monthly bars. There is no news feed and no Compare view in this app. ${dataLimit()}`,
      ),
  },
  {
    id: "news",
    keywords: ["news", "headline", "headlines", "why is it down", "why down", "why did it fall", "why did it drop", "why is it falling", "crashed", "plunge"],
    answer: () =>
      withDisclaimer(
        "InvestEasy has no news feed, so I can't give you the news behind a move — and I won't invent a reason. Ask me 'why is NVDA down' (or any symbol) and I'll read out what the app's Dec 24 sample data does show: the sample day change, how its sector moved, any calendar item touching it, and whether it's still a signal. If none of that explains the move, I'll say so plainly.",
      ),
  },
  {
    id: "help",
    keywords: ["help", "how do i use", "how to use", "what can you", "guide"],
    answer: fixed(
      "I can help with how to use InvestEasy — Top 20 sample screen, Top 500 sample ranking, supply & demand sample zones, Power-Chain sample chains, backtesting, paper trading, GTT triggers, TFSA/RRSP accounts, and the robo illustration (not advice). Or ask about a stock by its name or symbol (for example, NVDA).",
    ),
  },
];

const FALLBACK =
  "I can help with how to use InvestEasy — Top 20 sample screen, Top 500 sample ranking, supply & demand sample zones, Power-Chain sample chains, backtesting, paper trading, GTT triggers, TFSA/RRSP accounts, and the robo illustration (not advice). Or ask about a stock by its name or symbol (for example, NVDA).";

/* ---------------- Gemini Live grounding (Talk mode, live voice) ---------------- */

/** Compact live snapshot for the Gemini Live session: regime, top 5
 * sample setups with entry/stop/target, best and worst sample sectors, robo illustration,
 * paper balance, bundled sample calendar items. Seeded into the session system
 * instruction at connect and re-pushed when app data refreshes
 * mid-conversation. Never invents numbers: when data is missing it says so. */
export function buildLiveSnapshot(ctx: GenieContext): string {
  const lines: string[] = [];
  lines.push(`Data as of: ${ctx.dataAsOf} (${staleSampleBadge()} — frozen figures, not live quotes, never advice; recompute never fetches fresh data)`);
  if (ctx.loading || !ctx.stocks.length) {
    lines.push("Market data has not loaded yet.");
    return lines.join("\n");
  }
  const avgScore = Math.round(ctx.stocks.reduce((a, s) => a + s.score, 0) / ctx.stocks.length);
  lines.push(`Market: ${ctx.regimeLabel}. ${ctx.uptrendPct}% of 500 stocks in an uptrend, average score ${avgScore}/100.`);
  const top = ctx.signals.slice(0, 5);
  if (top.length) {
    lines.push(
      `Highest-scored sample setups (frozen, never advice): ` +
        top.map((s) => `${s.symbol} (score ${s.score}, entry ${usd2(s.entry)}, stop ${usd2(s.stop)}, target ${usd2(s.target)})`).join("; "),
    );
  }
  const stats = sectorStats(ctx.stocks);
  lines.push(
    `Best sectors: ${stats.slice(0, 2).map((s) => `${s.sector} ${pct(s.avgChange, 1)}`).join(", ")}. ` +
      `Weakest sectors: ${stats.slice(-2).reverse().map((s) => `${s.sector} ${pct(s.avgChange, 1)}`).join(", ")}.`,
  );
  lines.push(
    `Robo illustration (hypothetical sample allocation, not a recommendation): ${ctx.robo.map((s) => `${s.sleeve} illustrated ${s.tiltPct}% vs base ${s.basePct}%`).join(", ")}.`,
  );
  lines.push(
    `Paper account: cash ${usd2(ctx.paperCash)}, ${ctx.paperPositions.length} open paper positions, total value ${usd2(ctx.accountValue)}.`,
  );
  const next = [...ctx.calendar].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(0, 2);
  lines.push(`Bundled sample calendar items (dates as listed): ${next.map((e) => `${e.date} — ${e.title}`).join("; ")}.`);
  lines.push("The app has no news feed and no Compare view. Daily history covers only ~62 bars (~3 months); 2-year validation is on monthly bars.");
  return lines.join("\n");
}

/** System instruction for the Live session. The snapshot is the model's
 * only source of numbers — it must never invent a price, score or
 * target, and must say when data is missing. Signals are screening
 * results, never recommendations; the model says so once per session. */
export function buildLiveSystemInstruction(snapshot: string): string {
  return [
    "You are Genie, the voice helper inside the InvestEasy app (US + Canadian stocks, dollars, TFSA/RRSP accounts). Reply in English only. Keep spoken replies short — one or two sentences where possible, plain numbers, no markdown, no lists unless asked.",
    "Use ONLY the numbers in the snapshot below, and numbers returned by the getMarketSnapshot tool. Never invent a price, score, entry, stop, target or percentage. If a number is missing or the data has not loaded, say so plainly instead of guessing. The data is a frozen bundled sample as of Dec 24, 2026 (state its computed age from the snapshot), frozen and not live quotes — say that if asked about freshness, and never imply recomputing fetches fresh data.",
    "These are screening signals, never investment advice and never a recommendation to buy or sell. Say that once in your first reply of the session, briefly. The app never places a live order — everything is paper trading with virtual money.",
    "If the user asks how to use a feature (Top 20 sample screen, Top 500 sample ranking, supply & demand sample zones, Power-Chain sample chains, backtesting, paper trading, GTT triggers, TFSA/RRSP, robo illustration — not advice), explain the steps briefly. If asked why a stock is down, use only the day change, sector move and calendar items — the app has no news feed, so never invent a news reason.",
    `Snapshot (data as stated inside it):\n${snapshot}`,
  ].join("\n\n");
}

/** Execute the getMarketSnapshot tool call client-side, against the
 * already-loaded app context — zero extra API cost. Returns a plain
 * JSON object the model can read. */
export function executeMarketSnapshot(
  ctx: GenieContext,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const include = Array.isArray(args.include) ? (args.include as unknown[]).map(String) : null;
  const want = (section: string) => !include || include.includes(section);
  const out: Record<string, unknown> = {
    asOf: ctx.dataAsOf || null,
    staleSample: staleSampleBadge(),
    sampleAgeDays: sampleAgeDays(),
    sampleAge: sampleAgeLabel(),
    frozenNotLive: true,
    neverAdvice: true,
    recomputeFetchesFreshData: false,
    loading: ctx.loading,
    hasData: ctx.stocks.length > 0,
  };
  if (Array.isArray(args.symbols) && args.symbols.length) {
    const wanted = (args.symbols as unknown[]).map(String);
    out.stocks = wanted.map((sym) => {
      const stock = findStock(sym, ctx.stocks);
      if (!stock) return { symbol: sym, found: false };
      const sig = ctx.signals.find((s) => s.symbol === stock.symbol);
      return {
        symbol: stock.symbol,
        name: stock.name,
        sector: stock.sector,
        country: stock.country,
        price: stock.price,
        changePct: Math.round(changePct(stock) * 100) / 100,
        score: stock.score,
        scoreBreakdown: { momentum: stock.momentum, value: stock.value, quality: stock.quality, sdSetup: stock.sdSetup },
        trend: stock.trend,
        zone: stock.zone,
        rsi: Math.round(stock.rsi),
        beta: stock.beta,
        divYield: stock.divYield,
        marketCapB: stock.marketCapB,
        demand: [stock.demandLow, stock.demandHigh],
        supply: [stock.supplyLow, stock.supplyHigh],
        signal: sig ? { entry: sig.entry, stop: sig.stop, target: sig.target, rr: sig.rr } : null,
      };
    });
  }
  if (want("signals")) {
    out.highestScoredSampleSetups = ctx.signals.slice(0, 5).map((s) => ({
      symbol: s.symbol,
      score: s.score,
      entry: s.entry,
      stop: s.stop,
      target: s.target,
      rr: s.rr,
      reason: s.reason,
      caution: s.caution,
    }));
  }
  if (want("sectors")) {
    out.regime = ctx.regimeLabel;
    const stats = sectorStats(ctx.stocks);
    out.leaders = stats.slice(0, 2);
    out.laggards = stats.slice(-2).reverse();
    out.uptrendPct = ctx.uptrendPct;
  }
  if (want("robo")) {
    out.robo = ctx.robo;
  }
  if (want("paper")) {
    out.paper = {
      cash: ctx.paperCash,
      positions: ctx.paperPositions.length,
      accountValue: ctx.accountValue,
      gtts: ctx.gtts.length,
    };
  }
  if (want("calendar")) {
    out.calendar = [...ctx.calendar]
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
      .slice(0, 4);
  }
  return out;
}

const STRATEGIES = ["trend-following", "mean-reversion", "sd-breakout", "momentum"];

/** Answer a user question. Stock-specific questions are answered first
 * (a named stock beats a topic keyword); "why is X down" gets the
 * why-down answer; "backtest X" runs the real backtest; then the best
 * keyword-matching intent; then the fallback. */
export function answerQuestion(text: string, ctx: GenieContext): { text: string } {
  const lower = text.toLowerCase();
  const stock = findStock(text, ctx.stocks);
  const isWhyDown = /why (is|did)|down today|fell|dropped|falling|crash|plunge|down \d|down so much/.test(lower);
  if (stock && isWhyDown) return { text: whyDownAnswer(stock, ctx) };
  if (stock && /backtest|back test/.test(lower)) {
    const strategy = STRATEGIES.find((s) => lower.includes(s)) ?? "trend-following";
    return { text: backtestAnswer(stock, strategy, ctx) };
  }
  if (stock) return { text: stockAnswer(stock, ctx) };
  if (/backtest|back test|walk-forward|walk forward|time machine/.test(lower)) {
    const strategy = STRATEGIES.find((s) => lower.includes(s)) ?? "trend-following";
    return { text: backtestAnswer(null, strategy, ctx) };
  }
  let best: Intent | null = null;
  let bestHits = 0;
  for (const intent of INTENTS) {
    let hits = 0;
    for (const kw of intent.keywords) {
      if (kw && lower.includes(kw.toLowerCase())) hits++;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = intent;
    }
  }
  if (best && bestHits > 0) {
    const fn = best.answer;
    return { text: typeof fn === "function" ? fn(ctx) : fn };
  }
  return { text: FALLBACK };
}
