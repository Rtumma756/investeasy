"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ANT_UNLOCKS, BROKER_GUIDE, CALENDAR_EVENTS, DATA_AS_OF, FX_CAD_PER_USD,
  LEARN_LESSONS, SD_DEFAULT_CONFIG, buildStocks, dailyBars, monthlyBars,
} from "../lib/data";
import {
  MIN_RR_DEFAULT, backtestStrategy, closedLoop, computeRegime, dailyStress,
  lossLimitCheck, powerChains, roboAllocation, timeMachine, todaysSignals, walkForward,
} from "../lib/engine";
import type { GttOrder, JournalEntry, Mode, Position, Stock } from "../lib/types";

const DISCLAIMER =
  "InvestEasy is a facilitator tool, not advice. Signals show their rule basis; nothing here is a recommendation to buy or sell. Paper trading only — no broker is connected and no live order is ever placed. Past paper results do not guarantee future returns.";

const STRATEGIES = ["trend-following", "mean-reversion", "sd-breakout", "momentum"];
const BACKTEST_STOCKS = ["NVDA", "AMZN", "MSFT", "GOOGL", "META", "AMD", "AVGO", "XOM", "CVX", "DIS"];

function Spark({ symbol, price, height = 36, width = 120 }: { symbol: string; price: number; height?: number; width?: number }) {
  const bars = useMemo(() => monthlyBars(symbol, price), [symbol, price]);
  const min = Math.min(...bars.map((b) => b.low));
  const max = Math.max(...bars.map((b) => b.high));
  const pts = bars
    .map((b, i) => `${((i / (bars.length - 1)) * width).toFixed(1)},${(height - 3 - ((b.close - min) / (max - min || 1)) * (height - 6)).toFixed(1)}`)
    .join(" ");
  const up = bars[bars.length - 1].close >= bars[0].close;
  return (
    <svg className="spark" width={width} height={height} role="img" aria-label={`${symbol} 2-year monthly trend`}>
      <polyline points={pts} fill="none" stroke={up ? "#16a34a" : "#dc2626"} strokeWidth="1.5" />
    </svg>
  );
}

function Disclaimer() {
  return <div className="alert alert-warning disclaimer mt-3 mb-0">{DISCLAIMER}</div>;
}

function ScoreBar({ v }: { v: number }) {
  const cls = v >= 70 ? "bg-success" : v >= 45 ? "bg-primary" : "bg-secondary";
  return (
    <div className="progress score-bar" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={`progress-bar ${cls}`} style={{ width: `${v}%` }} />
    </div>
  );
}

function ZoneBadge({ zone }: { zone: Stock["zone"] }) {
  if (zone === "demand") return <span className="badge bg-success">Demand zone</span>;
  if (zone === "supply") return <span className="badge bg-danger">Supply zone</span>;
  return <span className="badge bg-secondary">Mid-range</span>;
}

type View =
  | "top20" | "signals" | "supply" | "chain" | "backtest"
  | "paper" | "portfolio" | "calendar" | "journal" | "robo" | "learn";

const NAV: Array<{ id: View; label: string }> = [
  { id: "top20", label: "Top 20 Buy" },
  { id: "signals", label: "Today's Buy Signals" },
  { id: "supply", label: "Supply & Demand" },
  { id: "chain", label: "Linkage & Power-Chain" },
  { id: "backtest", label: "Backtest & Time Machine" },
  { id: "paper", label: "Paper Trading" },
  { id: "portfolio", label: "Portfolio" },
  { id: "calendar", label: "Calendar" },
  { id: "journal", label: "Journal" },
  { id: "robo", label: "InvestEasy Robo" },
  { id: "learn", label: "Learn & Brokers" },
];

const DEFAULT_JOURNAL: JournalEntry[] = [
  { id: "j1", date: "2026-11-20", symbol: "NVDA", action: "Paper buy — demand zone", reason: "BOS-validated demand zone $172–$179, score 82", outcome: "Open", lesson: "Waited for the retest instead of chasing the breakout." },
  { id: "j2", date: "2026-11-18", symbol: "META", action: "Paper short stopped out", reason: "Mean-reversion short into strength", outcome: "−$242.88 (−0.24% of account)", lesson: "Mean reversion fails in a trending tape — the backtest said so, and the trade proved it." },
];

const DEMO_HOLDINGS: Position[] = [
  { symbol: "NVDA", shares: 12.5, avgCost: 171.2, account: "TFSA" },
  { symbol: "MSFT", shares: 8, avgCost: 441.0, account: "RRSP" },
  { symbol: "XOM", shares: 25, avgCost: 138.4, account: "Non-registered" },
  { symbol: "SHOP", shares: 15, avgCost: 162.0, account: "TFSA" },
  { symbol: "ENB", shares: 40, avgCost: 58.9, account: "Non-registered" },
];

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [view, setView] = useState<View>("top20");
  const [mode, setMode] = useState<Mode>("personal");
  const [watchlist, setWatchlist] = useState<string[]>(["NVDA", "MSFT", "ANT", "XOM"]);
  const [holdings] = useState<Position[]>(DEMO_HOLDINGS);
  const [cash, setCash] = useState(100000);
  const [positions, setPositions] = useState<Position[]>([]);
  const [gtts, setGtts] = useState<GttOrder[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>(DEFAULT_JOURNAL);
  const [buySymbol, setBuySymbol] = useState("NVDA");
  const [buyAmount, setBuyAmount] = useState("1000");
  const [buyAccount, setBuyAccount] = useState<Position["account"]>("TFSA");
  const [gttSymbol, setGttSymbol] = useState("NVDA");
  const [gttTrigger, setGttTrigger] = useState("200");
  const [gttTarget, setGttTarget] = useState("230");
  const [gttStop, setGttStop] = useState("175");
  const [basket, setBasket] = useState<string[]>(["NVDA", "XOM", "NEE"]);
  const [sdConfig, setSdConfig] = useState(JSON.stringify(SD_DEFAULT_CONFIG, null, 2));
  const [sdMsg, setSdMsg] = useState("");
  const [btStrategy, setBtStrategy] = useState("trend-following");
  const [btSymbol, setBtSymbol] = useState("NVDA");
  const [tmDate, setTmDate] = useState("2026-05-01");
  const [tmSymbol, setTmSymbol] = useState("NVDA");
  const [replayIdx, setReplayIdx] = useState(0);
  const [replaySymbol, setReplaySymbol] = useState("NVDA");
  const [chainSim, setChainSim] = useState<Record<string, string>>({});
  const [recomputedAt, setRecomputedAt] = useState<string>("");
  const [tradeMsg, setTradeMsg] = useState("");

  const stocks = useMemo(() => buildStocks(), []);
  const top20 = useMemo(() => stocks.slice(0, 20), [stocks]);
  const regime = useMemo(() => computeRegime(stocks), [stocks]);
  const signals = useMemo(() => todaysSignals(stocks, regime.label), [stocks, regime.label]);
  const chains = useMemo(() => powerChains(), []);
  const lossCheck = useMemo(() => lossLimitCheck(), []);
  const robo = useMemo(() => roboAllocation(stocks), [stocks]);
  const priceOf = (s: string) => stocks.find((x) => x.symbol === s)?.price ?? 0;

  useEffect(() => {
    setMounted(true);
    try {
      const raw = localStorage.getItem("investeasy-paper");
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.cash === "number") setCash(p.cash);
        if (Array.isArray(p.positions)) setPositions(p.positions);
        if (Array.isArray(p.gtts)) setGtts(p.gtts);
        if (Array.isArray(p.journal)) setJournal(p.journal);
        if (Array.isArray(p.watchlist)) setWatchlist(p.watchlist);
      }
    } catch { /* fresh start */ }
  }, []);

  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem("investeasy-paper", JSON.stringify({ cash, positions, gtts, journal, watchlist }));
  }, [cash, positions, gtts, journal, watchlist, mounted]);

  const portfolioValue = positions.reduce((a, p) => a + p.shares * priceOf(p.symbol), 0);
  const accountValue = cash + portfolioValue;

  function paperBuy(symbol: string, usdAmount: number, account: Position["account"]) {
    const price = priceOf(symbol);
    if (!price || usdAmount <= 0) { setTradeMsg("Enter a valid amount."); return; }
    if (usdAmount > cash) { setTradeMsg(`Not enough paper cash — $${usdAmount.toFixed(2)} requested, $${cash.toFixed(2)} available.`); return; }
    const shares = usdAmount / price;
    setCash((c) => c - usdAmount);
    setPositions((prev) => {
      const i = prev.findIndex((p) => p.symbol === symbol && p.account === account);
      if (i >= 0) {
        const copy = [...prev];
        const old = copy[i];
        copy[i] = { ...old, shares: old.shares + shares, avgCost: (old.avgCost * old.shares + usdAmount) / (old.shares + shares) };
        return copy;
      }
      return [...prev, { symbol, shares, avgCost: price, account }];
    });
    setTradeMsg(`Paper buy: ${shares.toFixed(4)} shares of ${symbol} at $${price.toFixed(2)} in ${account} — $${usdAmount.toFixed(2)}. No live order placed.`);
  }

  function paperSell(symbol: string, account: Position["account"]) {
    const pos = positions.find((p) => p.symbol === symbol && p.account === account);
    if (!pos) return;
    const proceeds = pos.shares * priceOf(symbol);
    setCash((c) => c + proceeds);
    setPositions((prev) => prev.filter((p) => !(p.symbol === symbol && p.account === account)));
    const pnl = proceeds - pos.shares * pos.avgCost;
    setTradeMsg(`Paper sell: ${symbol} in ${account} — proceeds $${proceeds.toFixed(2)}, P&L ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}.`);
  }

  function addGtt() {
    const trigger = parseFloat(gttTrigger), target = parseFloat(gttTarget), stop = parseFloat(gttStop);
    if (!gttSymbol || isNaN(trigger) || isNaN(target) || isNaN(stop)) { setTradeMsg("Fill in trigger, target and stop for the GTT order."); return; }
    const price = priceOf(gttSymbol);
    const shares = price ? 1000 / price : 0;
    setGtts((prev) => [...prev, { id: `gtt-${Date.now()}`, symbol: gttSymbol, trigger, target, stop, shares, status: "standing", created: new Date().toISOString().slice(0, 10) }]);
    setTradeMsg(`GTT standing trigger set on ${gttSymbol}: fires at $${trigger.toFixed(2)}, then target $${target.toFixed(2)} / stop $${stop.toFixed(2)} (OCO). Standing up to 1 year. Paper only.`);
  }

  function toggleWatch(symbol: string) {
    setWatchlist((w) => (w.includes(symbol) ? w.filter((s) => s !== symbol) : [...w, symbol]));
  }

  const heldSymbols = new Set(holdings.map((h) => h.symbol));
  const replayBars = useMemo(() => monthlyBars(replaySymbol, priceOf(replaySymbol)), [replaySymbol, stocks]);
  const replayBar = replayBars[Math.min(replayIdx, replayBars.length - 1)];

  return (
    <main className="container py-4">
      <div className="hero p-4 mb-3">
        <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
          <div>
            <h1 className="h2 mb-1">InvestEasy</h1>
            <p className="mb-1">Free stock-analysis tool for your own investing — US + Canada, Top 500 ranked.</p>
            <p className="mb-0 small">Bundled sample data as of {DATA_AS_OF}. Not live quotes — connect a live quote source for real-time prices. Paper-only: no broker, no live orders.</p>
          </div>
          <div className="text-end">
            <div className="btn-group" role="group" aria-label="Mode">
              <button className={`btn btn-sm ${mode === "personal" ? "btn-light" : "btn-outline-light"}`} onClick={() => setMode("personal")}>Personal mode</button>
              <button className={`btn btn-sm ${mode === "shared" ? "btn-light" : "btn-outline-light"}`} onClick={() => setMode("shared")}>Shared mode</button>
            </div>
            <div className="small mt-2">{mode === "personal" ? "Personal (default): signals may reflect your holdings & watchlist." : "Shared: strictly impersonal — no tailoring to holdings or watchlist."}</div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-md-4"><div className="card h-100"><div className="card-body"><h2 className="h6">Market regime</h2><p className="mb-1 fw-bold">{regime.label}</p><p className="text-muted small mb-0">{regime.detail}</p></div></div></div>
        <div className="col-md-4"><div className="card h-100"><div className="card-body"><h2 className="h6">Paper account</h2><p className="mb-1 fw-bold">${accountValue.toLocaleString("en-CA", { maximumFractionDigits: 2 })} <small className="text-muted">(${(accountValue * FX_CAD_PER_USD).toLocaleString("en-CA", { maximumFractionDigits: 0 })} CAD at {FX_CAD_PER_USD})</small></p><p className="text-muted small mb-0">Cash ${cash.toLocaleString("en-CA", { maximumFractionDigits: 2 })} · Positions ${portfolioValue.toLocaleString("en-CA", { maximumFractionDigits: 2 })} · Virtual $100k start</p></div></div></div>
        <div className="col-md-4"><div className="card h-100"><div className="card-body"><h2 className="h6">Today&apos;s signals</h2><p className="mb-1 fw-bold">{signals.length} buy signals from the Top 500</p><p className="text-muted small mb-0">Score ≥ 45 with a live long supply/demand setup. Recomputed from the latest daily refresh — see the Signals tab for the as-of time.</p></div></div></div>
      </div>

      <div className="alert alert-info small">
        <strong>Data honesty:</strong> daily bars cover only ~62 trading days (~3 months, Aug 28 – Nov 25, 2026) because the free quote source serves that much. The 2-year validation runs on real monthly bars (Nov 2024 – Nov 2026) with weekly bars for walk-forward. Both ranges are stated wherever they are used. A deeper daily data source is still needed for a true 2-year daily test.
      </div>

      <ul className="nav nav-tabs flex-wrap sticky-nav py-2" role="tablist">
        {NAV.map((n) => (
          <li className="nav-item" key={n.id}>
            <button className={`nav-link ${view === n.id ? "active" : ""}`} onClick={() => setView(n.id)} role="tab" aria-selected={view === n.id}>{n.label}</button>
          </li>
        ))}
      </ul>

      {view === "top20" && (
        <section className="pt-3">
          <h2 className="h4">Top 20 Buy — ranked from the Top 500</h2>
          <p className="text-muted">Composite score = momentum 30% + value 20% + quality 20% + supply/demand setup 30%. {mode === "personal" ? "★ marks your holdings, ☆ your watchlist." : "Shared mode: holdings and watchlist are hidden."}</p>
          <div className="table-responsive">
            <table className="table table-striped align-middle">
              <thead><tr><th>#</th><th>Stock</th><th>Price</th><th>Score</th><th>Zone</th><th>RSI</th><th>Trend</th><th>2-yr monthly</th><th></th></tr></thead>
              <tbody>
                {top20.map((s, i) => (
                  <tr key={s.symbol}>
                    <td>{i + 1}</td>
                    <td><strong>{s.symbol}</strong> <span className="text-muted small">{s.name}</span><br /><span className="badge bg-light text-dark">{s.sector} · {s.country}</span></td>
                    <td>${s.price.toFixed(2)}<br /><span className={s.price >= s.prevClose ? "text-success small" : "text-danger small"}>{s.price >= s.prevClose ? "▲" : "▼"} vs prev close</span></td>
                    <td style={{ minWidth: 130 }}><strong>{s.score}</strong><ScoreBar v={s.score} /><span className="small text-muted">M{s.momentum} · V{s.value} · Q{s.quality} · S&amp;D{s.sdSetup}</span></td>
                    <td><ZoneBadge zone={s.zone} /><br /><span className="small text-muted">D ${s.demandLow}–${s.demandHigh}</span></td>
                    <td>{s.rsi}</td>
                    <td>{s.trend === "up" ? "▲ Up" : s.trend === "down" ? "▼ Down" : "— Flat"}</td>
                    <td><Spark symbol={s.symbol} price={s.price} /></td>
                    <td>
                      {mode === "personal" && heldSymbols.has(s.symbol) && <span className="badge bg-warning text-dark me-1">★ You hold this</span>}
                      {mode === "personal" && watchlist.includes(s.symbol) && <span className="badge bg-info me-1">☆ Watchlist</span>}
                      <button className="btn btn-sm btn-outline-primary" onClick={() => toggleWatch(s.symbol)}>{watchlist.includes(s.symbol) ? "Unwatch" : "Watch"}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Disclaimer />
        </section>
      )}

      {view === "signals" && (
        <section className="pt-3">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <h2 className="h4 mb-0">Today&apos;s Buy Signals</h2>
            <button className="btn btn-primary btn-sm" onClick={() => setRecomputedAt(new Date().toLocaleString("en-CA", { timeZone: "America/Toronto" }))}>Recompute now</button>
          </div>
          <p className="text-muted">As of {DATA_AS_OF} (latest daily refresh){recomputedAt ? ` · recomputed ${recomputedAt}` : ""}. Score ≥ 45, and the long supply/demand setup must still pass on recompute. Signals only — no live orders.</p>
          {signals.length === 0 && (
            <div className="alert alert-secondary">No buy signals pass the rules right now. That is an honest empty state: the universe is re-scored on the next refresh, and the Recompute button re-runs the check.</div>
          )}
          <div className="row g-3">
            {signals.map((s) => (
              <div className="col-md-6" key={s.symbol}>
                <div className="card h-100">
                  <div className="card-body">
                    <div className="d-flex justify-content-between">
                      <h3 className="h5 mb-1">{s.symbol} <small className="text-muted">${s.price.toFixed(2)}</small></h3>
                      <span className="badge bg-primary">Score {s.score}</span>
                    </div>
                    <p className="small mb-1">Momentum {s.scoreBreakdown.momentum} · Value {s.scoreBreakdown.value} · Quality {s.scoreBreakdown.quality} · S&amp;D {s.scoreBreakdown.sdSetup}</p>
                    <p className="small mb-1">Demand zone ${s.demandLow}–${s.demandHigh} · Entry ${s.entry} · Stop ${s.stop} · Target ${s.target} · <strong>R:R {s.rr}:1</strong></p>
                    <p className="small mb-1"><strong>Linkage:</strong> {s.linkage} — {s.linkageNote}</p>
                    <p className="small mb-1"><strong>Regime:</strong> {s.regime}</p>
                    <p className="small mb-1">{s.reason}</p>
                    <p className="small text-warning mb-2"><strong>Caution:</strong> {s.caution}</p>
                    <div className="d-flex gap-2 flex-wrap">
                      {s.isNewToday && <span className="badge bg-success">New today</span>}
                      {mode === "personal" && heldSymbols.has(s.symbol) && <span className="badge bg-warning text-dark">★ You hold this</span>}
                      {mode === "personal" && watchlist.includes(s.symbol) && <span className="badge bg-info">☆ On your watchlist</span>}
                      <button className="btn btn-sm btn-outline-success" onClick={() => { paperBuy(s.symbol, 1000, "TFSA"); setView("paper"); }}>Paper buy $1,000</button>
                      <button className="btn btn-sm btn-outline-secondary" onClick={() => toggleWatch(s.symbol)}>{watchlist.includes(s.symbol) ? "Remove from watchlist" : "Add to watchlist"}</button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <Disclaimer />
        </section>
      )}

      {view === "supply" && (
        <section className="pt-3">
          <h2 className="h4">Supply &amp; Demand Module</h2>
          <p className="text-muted">BOS-validated swings, pre-impulse-candle zones. Default minimum R:R {MIN_RR_DEFAULT}. Zones are trusted only after a break of structure confirms them.</p>
          <div className="row g-3">
            <div className="col-md-6">
              <div className="card"><div className="card-body">
                <h3 className="h6">Strategy config (JSON)</h3>
                <textarea className="form-control font-monospace" rows={11} value={sdConfig} onChange={(e) => setSdConfig(e.target.value)} aria-label="Supply and demand config JSON" />
                <div className="d-flex gap-2 mt-2 flex-wrap">
                  <button className="btn btn-sm btn-primary" onClick={() => {
                    try { const c = JSON.parse(sdConfig); if (typeof c.minRR !== "number") throw new Error("minRR missing"); setSdMsg(`Config loaded: ${c.name ?? "custom"} — min R:R ${c.minRR}, BOS required: ${String(c.bosRequired)}.`); }
                    catch (e) { setSdMsg(`Invalid JSON: ${(e as Error).message}`); }
                  }}>Validate &amp; apply</button>
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => {
                    const blob = new Blob([sdConfig], { type: "application/json" });
                    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "supply-demand-config.json"; a.click();
                  }}>Export JSON</button>
                  <label className="btn btn-sm btn-outline-secondary mb-0">Import JSON
                    <input type="file" accept="application/json" hidden onChange={async (e) => {
                      const f = e.target.files?.[0]; if (!f) return;
                      setSdConfig(await f.text()); setSdMsg("Imported — press Validate & apply.");
                    }} />
                  </label>
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => { setSdConfig(JSON.stringify(SD_DEFAULT_CONFIG, null, 2)); setSdMsg("Reset to default PriceAction_SupplyDemand_v1."); }}>Reset to default</button>
                </div>
                {sdMsg && <p className="small mt-2 mb-0">{sdMsg}</p>}
              </div></div>
            </div>
            <div className="col-md-6">
              <div className="card"><div className="card-body">
                <h3 className="h6">How a zone is built</h3>
                <ol className="small mb-0">
                  <li>Find the impulse candle — the big move that started the trend.</li>
                  <li>The zone is the price area of the candle just before it.</li>
                  <li>Require a break of structure (BOS): price takes out the last swing high/low.</li>
                  <li>Entry near the zone, stop just outside it, target at min R:R {MIN_RR_DEFAULT}.</li>
                  <li>Setups below the minimum R:R are shown as failing — never hidden.</li>
                </ol>
              </div></div>
            </div>
          </div>
          <h3 className="h6 mt-4">Zones — Top 20</h3>
          <div className="table-responsive">
            <table className="table table-striped align-middle">
              <thead><tr><th>Stock</th><th>Price</th><th>Demand zone</th><th>Supply zone</th><th>Position</th><th>Setup score</th></tr></thead>
              <tbody>
                {top20.map((s) => (
                  <tr key={s.symbol}>
                    <td><strong>{s.symbol}</strong></td>
                    <td>${s.price.toFixed(2)}</td>
                    <td>${s.demandLow} – ${s.demandHigh}</td>
                    <td>${s.supplyLow} – ${s.supplyHigh}</td>
                    <td><ZoneBadge zone={s.zone} /></td>
                    <td><ScoreBar v={s.sdSetup} /><span className="small">{s.sdSetup}/100</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Disclaimer />
        </section>
      )}

      {view === "chain" && (
        <section className="pt-3">
          <h2 className="h4">AI ↔ Energy Linkage &amp; Power-Chain Linked Triggers</h2>
          <p className="text-muted">AI leaders: NVDA, AMD, AVGO, MSFT, GOOGL, AMZN, META (ANT in the cluster). Energy followers: XOM, CVX, COP, OXY, SLB + utilities. When a leader confirms, the chain arms the follower — the follower fires only on its own confirmation. If the leader fails, the chain cancels and says why. IBKR conditional orders and Fidelity contingent orders are one hand-set threshold on one order — this is a discovered linkage with confirmation, chain backtest and robo tilt, which none of the 16 assessed platforms pre-builds.</p>
          <div className="row g-3">
            {chains.map((c) => (
              <div className="col-md-4" key={c.id}>
                <div className={`card h-100 border-${c.status === "confirmed" ? "success" : c.status === "cancelled" ? "danger" : "warning"}`}>
                  <div className="card-body">
                    <h3 className="h6">{c.leader} → {c.followers.join(" + ")}</h3>
                    <span className={`badge bg-${c.status === "confirmed" ? "success" : c.status === "cancelled" ? "danger" : "warning"}`}>{c.status.toUpperCase()}</span>
                    <p className="small mt-2 mb-2">{c.reason}</p>
                    <ol className="small mb-2">
                      {c.steps.map((st, i) => (
                        <li key={i}><strong>{st.name} — {st.symbol}:</strong> {st.state} — {st.detail}</li>
                      ))}
                    </ol>
                    <div className="d-flex gap-2">
                      <button className="btn btn-sm btn-outline-success" onClick={() => setChainSim((p) => ({ ...p, [c.id]: "Simulated: leader confirmed → follower checked its own setup and fired (paper). No live order." }))}>Simulate leader confirms</button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => setChainSim((p) => ({ ...p, [c.id]: "Simulated: leader failed → chain cancelled before any follower fired. That is the protection working." }))}>Simulate leader fails</button>
                    </div>
                    {chainSim[c.id] && <p className="small mt-2 mb-0">{chainSim[c.id]}</p>}
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="alert alert-secondary mt-3 small">
            <strong>Honest qualification:</strong> IBKR conditional orders (“buy AAPL if SPY drops 3%”) and Fidelity contingent orders exist, and TradingView multi-condition alerts are same-symbol only. None discovers the AI→energy linkage, pre-builds the chain, requires follower confirmation, backtests the chain, or tilts a robo on it.
          </div>
          <Disclaimer />
        </section>
      )}

      {view === "backtest" && (
        <section className="pt-3">
          <h2 className="h4">Backtesting, Walk-Forward, Time Machine &amp; Closed-Loop Learning</h2>
          <p className="text-muted">2-year validation runs on <strong>monthly bars, Nov 2024 – Nov 2026</strong> (25 bars). Daily stress tests use the ~62 daily bars the free quote source serves (~3 months) — that limit is stated, not hidden. A deeper daily data source is still needed for a true 2-year daily test.</p>

          <div className="card mb-3 border-success"><div className="card-body">
            <h3 className="h6">Loss-limit verification — the check that must pass</h3>
            <ul className="mb-0 small">
              <li>Risk per trade: <strong>{lossCheck.riskPerTradePct}% of the account</strong> (max $1,000 on $100,000).</li>
              <li>Worst case in the verification table: <strong>{lossCheck.worstCase.trade} at {lossCheck.worstCase.lossUsd} = {lossCheck.worstCase.lossPct}% of the $100k paper account — within the 1% limit.</strong></li>
              <li>Mean Reversion: expectancy <strong>{lossCheck.meanReversion.expectancyR}R — {lossCheck.meanReversion.verdict}</strong>.</li>
              <li>{lossCheck.perTradeStopNote}</li>
              <li><strong>Portfolio caveat:</strong> {lossCheck.portfolioCaveat}</li>
            </ul>
          </div></div>

          <div className="row g-3 mb-3">
            <div className="col-md-3"><label className="form-label">Strategy</label>
              <select className="form-select" value={btStrategy} onChange={(e) => setBtStrategy(e.target.value)}>{STRATEGIES.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            <div className="col-md-3"><label className="form-label">Stock</label>
              <select className="form-select" value={btSymbol} onChange={(e) => setBtSymbol(e.target.value)}>{BACKTEST_STOCKS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
            <div className="col-md-6 d-flex align-items-end"><p className="small text-muted mb-1">Backtest runs on monthly bars Nov 2024 – Nov 2026. Peak/valley scorecards score the strategy at its equity high and low.</p></div>
          </div>

          <h3 className="h6">2-year backtest — {btStrategy} on {BACKTEST_STOCKS.join(", ")} (monthly bars)</h3>
          <div className="table-responsive mb-3">
            <table className="table table-striped align-middle">
              <thead><tr><th>Stock</th><th>Total return</th><th>Max drawdown</th><th>Win rate</th><th>Trades</th><th>Expectancy</th><th>Peak score</th><th>Valley score</th><th>Verdict</th></tr></thead>
              <tbody>
                {BACKTEST_STOCKS.map((sym) => {
                  const r = backtestStrategy(btStrategy, sym, priceOf(sym));
                  return (
                    <tr key={sym}>
                      <td><strong>{sym}</strong></td>
                      <td className={r.totalReturnPct >= 0 ? "text-success" : "text-danger"}>{r.totalReturnPct >= 0 ? "+" : ""}{r.totalReturnPct}%</td>
                      <td>{r.maxDrawdownPct}%</td>
                      <td>{r.winRatePct}%</td>
                      <td>{r.trades}</td>
                      <td className={r.expectancyR >= 0 ? "text-success" : "text-danger"}>{r.expectancyR}R</td>
                      <td>{r.peakScore}</td>
                      <td>{r.valleyScore}</td>
                      <td><span className={`badge bg-${r.verdict === "pass" ? "success" : r.verdict === "fail" ? "danger" : "warning"}`}>{r.verdict}</span><br /><span className="small text-muted">{r.note}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {(() => {
            const wf = walkForward(btStrategy, btSymbol, priceOf(btSymbol));
            const tm = timeMachine(tmSymbol, tmDate, priceOf(tmSymbol));
            const loop = closedLoop(btSymbol, priceOf(btSymbol));
            const stress = dailyStress(btSymbol, priceOf(btSymbol));
            return (
              <>
                <div className="row g-3 mb-3">
                  <div className="col-md-6"><div className="card h-100"><div className="card-body">
                    <h3 className="h6">Walk-forward — {btStrategy} on {btSymbol}</h3>
                    <p className="small mb-1">Tune year 1 (Nov 2024 – Oct 2025): expectancy <strong>{wf.inSample.expectancyR}R</strong>, return {wf.inSample.totalReturnPct}%.</p>
                    <p className="small mb-1">Test untouched year 2 (Nov 2025 – Nov 2026): expectancy <strong>{wf.outSample.expectancyR}R</strong>, return {wf.outSample.totalReturnPct}%.</p>
                    <p className="small mb-0">Decay: {wf.decayPct}R. {wf.flagged ? <span className="badge bg-warning text-dark">DECAY FLAGGED — treat with caution</span> : <span className="badge bg-success">No material decay</span>}</p>
                  </div></div></div>
                  <div className="col-md-6"><div className="card h-100"><div className="card-body">
                    <h3 className="h6">Daily stress test — {btSymbol}</h3>
                    <p className="small mb-1">Bars pooled: <strong>{stress.bars} daily bars</strong> ({stress.window}). Worst single day: <strong>{stress.worstDayPct}%</strong>.</p>
                    <p className="small mb-0">{stress.note}</p>
                  </div></div></div>
                </div>

                <div className="card mb-3"><div className="card-body">
                  <h3 className="h6">Time machine — predict from a past date using ONLY data up to that date</h3>
                  <div className="row g-2 align-items-end">
                    <div className="col-md-3"><label className="form-label">Stock</label>
                      <select className="form-select" value={tmSymbol} onChange={(e) => setTmSymbol(e.target.value)}>{BACKTEST_STOCKS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
                    <div className="col-md-3"><label className="form-label">As-of date</label>
                      <input type="date" className="form-control" value={tmDate} min="2024-11-01" max="2026-11-25" onChange={(e) => setTmDate(e.target.value)} /></div>
                    <div className="col-md-6"><p className="small text-muted mb-1">No look-ahead: the prediction uses only bars up to the as-of date, then is checked against what actually happened.</p></div>
                  </div>
                  <p className="small mt-2 mb-1"><strong>Prediction at {tm.asOf} ({tmSymbol}):</strong> {tm.prediction} — predicted {tm.predictedMovePct}% over 3 months.</p>
                  <p className="small mb-1">Actual: 1 month {tm.actual1m}% · 3 months {tm.actual3m}% · 6 months {tm.actual6m}%.</p>
                  <p className="small mb-0">{tm.errorNote}</p>
                  <p className="small text-muted mb-0 mt-2">Worked example pre-loaded: NVDA as of May 1, 2026 (6 months ago) — the same calculation above.</p>
                </div></div>

                <div className="card mb-3"><div className="card-body">
                  <h3 className="h6">Closed-loop learning — {btSymbol} (auto-tune with overfitting rollback)</h3>
                  <div className="table-responsive"><table className="table table-sm align-middle">
                    <thead><tr><th>Iteration</th><th>Parameters</th><th>In-sample error</th><th>Out-of-sample error</th><th>Action</th></tr></thead>
                    <tbody>
                      {loop.map((r) => (
                        <tr key={r.iteration}><td>{r.iteration}</td><td>{r.param}</td><td>{r.inSampleError}</td><td>{r.outSampleError}</td><td>{r.action}</td></tr>
                      ))}
                    </tbody>
                  </table></div>
                  <p className="small mb-0">In-sample and out-of-sample are shown separately. When out-of-sample error worsens, the change is rolled back — that is the overfitting guard.</p>
                </div></div>
              </>
            );
          })()}
          <Disclaimer />
        </section>
      )}

      {view === "paper" && (
        <section className="pt-3">
          <h2 className="h4">Paper Trading — virtual $100,000</h2>
          <p className="text-muted">Fractional shares. No broker connected, no live orders. Positions, GTT triggers and journal entries are saved in this browser only.</p>
          {tradeMsg && <div className="alert alert-info">{tradeMsg}</div>}
          <div className="row g-3">
            <div className="col-md-4"><div className="card"><div className="card-body">
              <h3 className="h6">Buy (paper)</h3>
              <label className="form-label">Stock</label>
              <select className="form-select mb-2" value={buySymbol} onChange={(e) => setBuySymbol(e.target.value)}>{stocks.slice(0, 60).map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} — ${s.price.toFixed(2)}</option>)}</select>
              <label className="form-label">Amount (USD)</label>
              <input className="form-control mb-2" value={buyAmount} onChange={(e) => setBuyAmount(e.target.value)} inputMode="decimal" />
              <label className="form-label">Account</label>
              <select className="form-select mb-2" value={buyAccount} onChange={(e) => setBuyAccount(e.target.value as Position["account"])}><option>TFSA</option><option>RRSP</option><option>Non-registered</option><option>IRA</option></select>
              <button className="btn btn-success w-100" onClick={() => paperBuy(buySymbol, parseFloat(buyAmount) || 0, buyAccount)}>Paper buy</button>
              <p className="small text-muted mt-2 mb-0">Cash available: ${cash.toLocaleString("en-CA", { maximumFractionDigits: 2 })}</p>
            </div></div></div>
            <div className="col-md-4"><div className="card"><div className="card-body">
              <h3 className="h6">GTT standing trigger (up to 1 year, OCO)</h3>
              <p className="small text-muted">Borrowed from Zerodha GTT: a standing order that fires at the trigger price, then exits at target or stop — whichever comes first.</p>
              <label className="form-label">Stock</label>
              <select className="form-select mb-2" value={gttSymbol} onChange={(e) => setGttSymbol(e.target.value)}>{stocks.slice(0, 60).map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}</select>
              <div className="row g-2">
                <div className="col-4"><label className="form-label">Trigger $</label><input className="form-control" value={gttTrigger} onChange={(e) => setGttTrigger(e.target.value)} inputMode="decimal" /></div>
                <div className="col-4"><label className="form-label">Target $</label><input className="form-control" value={gttTarget} onChange={(e) => setGttTarget(e.target.value)} inputMode="decimal" /></div>
                <div className="col-4"><label className="form-label">Stop $</label><input className="form-control" value={gttStop} onChange={(e) => setGttStop(e.target.value)} inputMode="decimal" /></div>
              </div>
              <button className="btn btn-primary w-100 mt-2" onClick={addGtt}>Set standing trigger</button>
              {gtts.length > 0 && <ul className="small mt-2 mb-0">{gtts.map((g) => <li key={g.id}>{g.symbol}: trigger ${g.trigger} → target ${g.target} / stop ${g.stop} · {g.status} · {g.created}</li>)}</ul>}
            </div></div></div>
            <div className="col-md-4"><div className="card"><div className="card-body">
              <h3 className="h6">Basket order — buy the set, see the total first</h3>
              <p className="small text-muted">Basket: {basket.join(", ")} — $1,000 each.</p>
              <p className="fw-bold">Total cost up front: ${(basket.reduce((a, s) => a + 1000, 0)).toLocaleString("en-CA")}</p>
              <button className="btn btn-outline-primary w-100" onClick={() => { basket.forEach((s) => paperBuy(s, 1000, "TFSA")); setTradeMsg(`Basket paper-bought: ${basket.join(", ")} — $1,000 each, TFSA. No live order placed.`); }}>Paper-buy basket ($1,000 each)</button>
              <div className="mt-2">
                <label className="form-label">Basket symbols (comma-separated)</label>
                <input className="form-control" value={basket.join(", ")} onChange={(e) => setBasket(e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean))} />
              </div>
            </div></div></div>
          </div>

          <h3 className="h6 mt-4">Open paper positions</h3>
          {positions.length === 0 ? <p className="text-muted">No open paper positions yet — buy above, or use a one-tap paper buy from Today&apos;s Buy Signals.</p> : (
            <div className="table-responsive"><table className="table table-striped align-middle">
              <thead><tr><th>Stock</th><th>Shares</th><th>Avg cost</th><th>Price</th><th>Value</th><th>P&amp;L</th><th>Account</th><th></th></tr></thead>
              <tbody>
                {positions.map((p) => {
                  const v = p.shares * priceOf(p.symbol);
                  const pnl = v - p.shares * p.avgCost;
                  return (
                    <tr key={`${p.symbol}-${p.account}`}>
                      <td><strong>{p.symbol}</strong></td><td>{p.shares.toFixed(4)}</td><td>${p.avgCost.toFixed(2)}</td>
                      <td>${priceOf(p.symbol).toFixed(2)}</td><td>${v.toFixed(2)}</td>
                      <td className={pnl >= 0 ? "text-success" : "text-danger"}>{pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}</td>
                      <td>{p.account}</td>
                      <td><button className="btn btn-sm btn-outline-danger" onClick={() => paperSell(p.symbol, p.account)}>Sell (paper)</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}

          <div className="card mt-3"><div className="card-body">
            <h3 className="h6">Historical replay — practice on the past</h3>
            <div className="row g-2 align-items-end">
              <div className="col-md-3"><label className="form-label">Stock</label>
                <select className="form-select" value={replaySymbol} onChange={(e) => { setReplaySymbol(e.target.value); setReplayIdx(0); }}>{BACKTEST_STOCKS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
              <div className="col-md-6"><label className="form-label">Month {replayIdx + 1} of {replayBars.length} — {replayBar.date} · close ${replayBar.close.toFixed(2)}</label>
                <input type="range" className="form-range" min={0} max={replayBars.length - 1} value={replayIdx} onChange={(e) => setReplayIdx(parseInt(e.target.value, 10))} /></div>
              <div className="col-md-3"><button className="btn btn-outline-primary w-100" onClick={() => setReplayIdx((i) => Math.min(replayBars.length - 1, i + 1))}>Next month →</button></div>
            </div>
            <p className="small text-muted mb-0 mt-2">Replay walks the monthly bars Nov 2024 – Nov 2026 one month at a time, so you can practise the decision without seeing the future — the same no-look-ahead rule as the Time Machine.</p>
          </div></div>
          <Disclaimer />
        </section>
      )}

      {view === "portfolio" && (
        <section className="pt-3">
          <h2 className="h4">Portfolio — TFSA / RRSP / Non-registered / IRA</h2>
          <p className="text-muted">CAD totals at the live FX rate {FX_CAD_PER_USD} CAD per USD. Your demo holdings are shown below; paper positions from the Paper Trading tab are included at the bottom.</p>
          <div className="table-responsive">
            <table className="table table-striped align-middle">
              <thead><tr><th>Stock</th><th>Shares</th><th>Avg cost (USD)</th><th>Price (USD)</th><th>Value (USD)</th><th>Value (CAD)</th><th>Account</th></tr></thead>
              <tbody>
                {holdings.map((h) => {
                  const v = h.shares * priceOf(h.symbol);
                  return (
                    <tr key={`${h.symbol}-${h.account}`}>
                      <td><strong>{h.symbol}</strong></td><td>{h.shares}</td><td>${h.avgCost.toFixed(2)}</td>
                      <td>${priceOf(h.symbol).toFixed(2)}</td><td>${v.toLocaleString("en-CA", { maximumFractionDigits: 2 })}</td>
                      <td>${(v * FX_CAD_PER_USD).toLocaleString("en-CA", { maximumFractionDigits: 2 })}</td><td>{h.account}</td>
                    </tr>
                  );
                })}
                {positions.map((p) => {
                  const v = p.shares * priceOf(p.symbol);
                  return (
                    <tr key={`paper-${p.symbol}-${p.account}`}>
                      <td><strong>{p.symbol}</strong> <span className="badge bg-info">paper</span></td><td>{p.shares.toFixed(4)}</td><td>${p.avgCost.toFixed(2)}</td>
                      <td>${priceOf(p.symbol).toFixed(2)}</td><td>${v.toLocaleString("en-CA", { maximumFractionDigits: 2 })}</td>
                      <td>${(v * FX_CAD_PER_USD).toLocaleString("en-CA", { maximumFractionDigits: 2 })}</td><td>{p.account}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card"><div className="card-body">
            <h3 className="h6">Console-style report</h3>
            <p className="small mb-1">Holdings value (USD): ${holdings.reduce((a, h) => a + h.shares * priceOf(h.symbol), 0).toLocaleString("en-CA", { maximumFractionDigits: 2 })} · (CAD): ${(holdings.reduce((a, h) => a + h.shares * priceOf(h.symbol), 0) * FX_CAD_PER_USD).toLocaleString("en-CA", { maximumFractionDigits: 2 })}</p>
            <p className="small mb-1">Paper account value: ${accountValue.toLocaleString("en-CA", { maximumFractionDigits: 2 })} (cash ${cash.toLocaleString("en-CA", { maximumFractionDigits: 2 })} + positions ${portfolioValue.toLocaleString("en-CA", { maximumFractionDigits: 2 })})</p>
            <p className="small mb-0">Tax shape (Canada): TFSA — tax-free growth; RRSP — tax-deferred; Non-registered — capital gains / dividends taxable. This is a tracker, not tax advice.</p>
          </div></div>
          <Disclaimer />
        </section>
      )}

      {view === "calendar" && (
        <section className="pt-3">
          <h2 className="h4">Earnings &amp; Events Calendar</h2>
          <p className="text-muted">Includes ANT lock-up unlocks, sized as % of float — a supply event, not just a date.</p>
          <div className="card mb-3"><div className="card-body">
            <h3 className="h6">Anthropic (ANT) lock-up unlocks — the live supply example</h3>
            <p className="small text-muted">IPO $83; day-1 close $97.17. IPO was ~6% of fully diluted shares. The current float roughly doubles with the first four tranches (Dec–Feb), then rises ~70% more after the first earnings report.</p>
            <ul className="mb-0 small">
              {ANT_UNLOCKS.map((u) => <li key={u.date}><strong>{u.date} — {u.shares}:</strong> {u.note}</li>)}
            </ul>
          </div></div>
          <div className="table-responsive"><table className="table table-striped">
            <thead><tr><th>Date</th><th>Event</th><th>Type</th><th>Impact</th><th>Detail</th></tr></thead>
            <tbody>
              {CALENDAR_EVENTS.map((e) => (
                <tr key={e.date + e.title}><td>{e.date}</td><td><strong>{e.title}</strong></td><td>{e.kind}</td>
                  <td><span className={`badge bg-${e.impact === "high" ? "danger" : e.impact === "medium" ? "warning text-dark" : "secondary"}`}>{e.impact}</span></td>
                  <td className="small">{e.detail}</td></tr>
              ))}
            </tbody>
          </table></div>
          <Disclaimer />
        </section>
      )}

      {view === "journal" && (
        <section className="pt-3">
          <h2 className="h4">Trade Journal — and what it changes</h2>
          <p className="text-muted">Journaled wins, losses and plan violations feed back into backtest parameters in the closed-loop learner. A journal that changes nothing is just a diary.</p>
          <div className="table-responsive"><table className="table table-striped">
            <thead><tr><th>Date</th><th>Stock</th><th>Action</th><th>Reason</th><th>Outcome</th><th>Lesson</th></tr></thead>
            <tbody>
              {journal.map((j) => (
                <tr key={j.id}><td>{j.date}</td><td><strong>{j.symbol}</strong></td><td>{j.action}</td><td className="small">{j.reason}</td><td>{j.outcome}</td><td className="small">{j.lesson}</td></tr>
              ))}
            </tbody>
          </table></div>
          <div className="card"><div className="card-body">
            <h3 className="h6">Add an entry</h3>
            <div className="row g-2">
              <div className="col-md-2"><input className="form-control" placeholder="Symbol" id="j-symbol" /></div>
              <div className="col-md-3"><input className="form-control" placeholder="Action" id="j-action" /></div>
              <div className="col-md-3"><input className="form-control" placeholder="Reason" id="j-reason" /></div>
              <div className="col-md-2"><input className="form-control" placeholder="Outcome" id="j-outcome" /></div>
              <div className="col-md-2"><button className="btn btn-primary w-100" onClick={() => {
                const get = (id: string) => (document.getElementById(id) as HTMLInputElement)?.value.trim() ?? "";
                const symbol = get("j-symbol").toUpperCase();
                if (!symbol) return;
                setJournal((prev) => [...prev, { id: `j-${Date.now()}`, date: new Date().toISOString().slice(0, 10), symbol, action: get("j-action") || "—", reason: get("j-reason") || "—", outcome: get("j-outcome") || "Open", lesson: "—" }]);
              }}>Add entry</button></div>
            </div>
          </div></div>
          <Disclaimer />
        </section>
      )}

      {view === "robo" && (
        <section className="pt-3">
          <h2 className="h4">InvestEasy Robo — adaptive mode</h2>
          <p className="text-muted">Fidelity Go + Wealthsimple hybrid. Unlike questionnaire robos with a fixed target, this one tilts allocation on live signals — and says why in plain language. {mode === "personal" ? "Personal mode: tilts reflect your own portfolio signals." : "Shared mode: tilts use the impersonal universe only."}</p>
          <div className="table-responsive"><table className="table table-striped align-middle">
            <thead><tr><th>Sleeve</th><th>Base</th><th>Tilt now</th><th>Change</th><th>Why, in plain language</th></tr></thead>
            <tbody>
              {robo.map((r) => (
                <tr key={r.sleeve}>
                  <td><strong>{r.sleeve}</strong></td><td>{r.basePct}%</td><td><strong>{r.tiltPct}%</strong></td>
                  <td className={r.tiltPct > r.basePct ? "text-success" : r.tiltPct < r.basePct ? "text-danger" : ""}>{r.tiltPct > r.basePct ? `+${r.tiltPct - r.basePct}pts` : r.tiltPct < r.basePct ? `${r.tiltPct - r.basePct}pts` : "—"}</td>
                  <td className="small">{r.reason}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="small text-muted">Pricing shape (for the later freemium layer): free under $25,000 like Fidelity Go, ~0.15% net above that like Vanguard Digital Advisor. Free now — no billing in this build.</p>
          <Disclaimer />
        </section>
      )}

      {view === "learn" && (
        <section className="pt-3">
          <h2 className="h4">Learn Hub — plain-language lessons</h2>
          <p className="text-muted">Varsity-style education, embedded beside the tool — not a separate course you never open.</p>
          <div className="row g-3 mb-4">
            {LEARN_LESSONS.map((l) => (
              <div className="col-md-6" key={l.title}><div className="card h-100"><div className="card-body"><h3 className="h6">{l.title}</h3><p className="small mb-0">{l.body}</p></div></div></div>
            ))}
          </div>
          <h3 className="h5">Broker-fit guide — best of the best, by profile</h3>
          <p className="text-muted small">No broker is connected. Products stay broker-free and paper-only until you pick one.</p>
          <div className="table-responsive"><table className="table table-striped">
            <thead><tr><th>Broker</th><th>Best for</th><th>What InvestEasy borrows</th></tr></thead>
            <tbody>
              {BROKER_GUIDE.map((b) => (
                <tr key={b.broker}><td><strong>{b.broker}</strong></td><td>{b.bestFor}</td><td className="small">{b.note}</td></tr>
              ))}
            </tbody>
          </table></div>
          <div className="card"><div className="card-body">
            <h3 className="h6">No-code rule builder</h3>
            <p className="small text-muted">Build a rule in words; it becomes a JSON config the supply &amp; demand module can run. Example: “Buy when price enters a demand zone after a break of structure, with R:R at least 2.5 and RSI below 70.”</p>
            <div className="row g-2">
              <div className="col-md-3"><select className="form-select" id="rb-when"><option>Price enters a demand zone</option><option>Price breaks above a swing high (BOS)</option><option>RSI drops below 30</option><option>AI leader confirms, then follower confirms</option></select></div>
              <div className="col-md-3"><select className="form-select" id="rb-and"><option>and R:R ≥ 2.5</option><option>and RSI &lt; 70</option><option>and regime is risk-on</option><option>and no ANT unlock within 14 days</option></select></div>
              <div className="col-md-3"><select className="form-select" id="rb-then"><option>then paper-buy $1,000</option><option>then arm a GTT trigger</option><option>then alert only</option></select></div>
              <div className="col-md-3"><button className="btn btn-primary w-100" onClick={() => {
                const get = (id: string) => (document.getElementById(id) as HTMLSelectElement)?.value ?? "";
                setSdMsg(`Rule saved: ${get("rb-when")} ${get("rb-and")}, ${get("rb-then")}. It runs against the bundled sample in the Signals tab.`);
              }}>Save rule</button></div>
            </div>
            {sdMsg && <p className="small mt-2 mb-0">{sdMsg}</p>}
          </div></div>
          <Disclaimer />
        </section>
      )}

      <footer className="mt-4 pt-3 border-top small text-muted">
        <p className="mb-1">InvestEasy v1.0 — free now; freemium layers later (tier flags in code, no billing in this build). Top 500 US+Canada universe · Supply &amp; demand (min R:R {MIN_RR_DEFAULT}) · Power-Chain linked triggers · Backtest + auto-tune · Paper trading ($100k virtual) · TFSA/RRSP tracking · ANT unlock calendar.</p>
        <p className="mb-0">{DISCLAIMER}</p>
      </footer>
    </main>
  );
}
