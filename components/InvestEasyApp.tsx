"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ANT_UNLOCKS, BROKER_GUIDE, CALENDAR_EVENTS, DATA_AS_OF, FX_CAD_PER_USD,
  LEARN_LESSONS, SD_DEFAULT_CONFIG, buildStocks, dailyBars, monthlyBars,
} from "../lib/data";
import {
  MIN_RR_DEFAULT, backtestStrategy, closedLoop, computeRegime, dailyStress,
  lossLimitCheck, powerChains, roboAllocation, timeMachine, todaysSignals, walkForward,
} from "../lib/engine";
import Genie from "./Genie";
import StaleBadge from "./StaleBadge";
import { RECOMPUTE_SAMPLE_NOTE, staleSampleBanner } from "../lib/sample-age";
import { hashForView, parseHash } from "../lib/hash-route";
import { planBasketBuy } from "../lib/paper-basket";
import { handleBrandHomeClick } from "../lib/brand-home";
import { storageKey } from "../lib/data-env.mjs";
import type { GenieContext } from "../lib/genie";
import type { GttOrder, JournalEntry, Mode, Position, PowerChain, Stock } from "../lib/types";

const DISCLAIMER =
  "InvestEasy is a facilitator tool, not advice. Signals show their rule basis; nothing here is a recommendation to buy or sell. Paper trading only — no broker is connected and no live order is ever placed. Past paper results do not guarantee future returns.";

/* Money formatting — every $ figure renders with exactly 2 decimals.
   Two paths used to drop the trailing zero: raw interpolation ("$322.3")
   and toLocaleString with only maximumFractionDigits: 2 ("$151.2").
   money() is for plain prices (no grouping, as prices already render);
   moneyGrouped() is for account / cash / holdings totals (grouped
   thousands, as they already render). Whole-dollar figures that
   intentionally carry maximumFractionDigits: 0 ($100,000) are untouched. */
const money = (n: number) => n.toFixed(2);
const moneyGrouped = (n: number) =>
  n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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

/* Short disclaimer on every view: one line, full text behind "Learn more". */
function Disclaimer() {
  return (
    <div className="alert alert-warning disclaimer mt-3 mb-0">
      Signals only — not advice. Paper trading only; no live orders, ever.
      <details className="mt-1">
        <summary>Learn more</summary>
        <span>{DISCLAIMER}</span>
      </details>
    </div>
  );
}

/* ---------------- Carousel (same pattern as Exam Prep dashboard) ---------------- */
/* One step at a time: Previous/Next buttons, clickable dots, touch swipe, arrow keys,
   and mouse/trackpad drag — a drag across a card advances it instead of selecting text. */
function useCarousel(count: number) {
  const [idx, setIdx] = useState(0);
  const [dragging, setDragging] = useState(false);
  /* Direction of travel, for the slide-in animation: the content enters from
     the side you moved toward (Framer lesson — motion should follow the
     gesture, not snap). next/prev set it; go() compares with the current step. */
  const [dir, setDir] = useState<1 | -1>(1);
  const safe = Math.max(0, Math.min(idx, Math.max(count - 1, 0)));
  const touchXRef = useRef<number | null>(null);
  const dragRef = useRef<{ x: number; active: boolean; id: number } | null>(null);
  const next = () => { setDir(1); setIdx((i) => Math.min(i + 1, Math.max(count - 1, 0))); };
  const prev = () => { setDir(-1); setIdx((i) => Math.max(i - 1, 0)); };
  const go = (i: number) => { setDir(i >= safe ? 1 : -1); setIdx(Math.max(0, Math.min(i, Math.max(count - 1, 0)))); };
  const onTouchStart = (e: React.TouchEvent) => { touchXRef.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchXRef.current === null) return;
    const dx = e.changedTouches[0].clientX - touchXRef.current;
    touchXRef.current = null;
    if (Math.abs(dx) < 50) return;
    if (dx < 0) next(); else prev();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
  };
  /* Pointer drag: mouse (and pen) only — touch already has its own swipe handlers,
     and handling both would advance twice. Drags starting on a control (input,
     select, button, link) are left alone so the control still works. */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    if ((e.target as HTMLElement).closest("input,select,textarea,button,a")) return;
    dragRef.current = { x: e.clientX, active: false, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    if (!d.active && Math.abs(e.clientX - d.x) > 8) {
      d.active = true;
      setDragging(true);
      window.getSelection()?.removeAllRanges();
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || e.pointerId !== d.id) return;
    if (d.active) {
      setDragging(false);
      window.getSelection()?.removeAllRanges();
      const dx = e.clientX - d.x;
      if (Math.abs(dx) >= 50) { if (dx < 0) next(); else prev(); }
    }
  };
  const onPointerCancel = () => { dragRef.current = null; setDragging(false); };
  return { idx: safe, dir, dragging, next, prev, go, onTouchStart, onTouchEnd, onKeyDown, onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}

function CarouselNav({ label, count, c }: { label: string; count: number; c: ReturnType<typeof useCarousel> }) {
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-center mt-3 gap-2">
      <button className="btn btn-outline-primary" onClick={c.prev} disabled={c.idx === 0} aria-label={`Previous ${label}`}>
        ← Previous
      </button>
      <div className="d-flex flex-wrap justify-content-center gap-1 align-items-center" style={{ maxWidth: "100%" }} role="tablist" aria-label={`Choose ${label}`}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} className="carousel-dot" onClick={() => c.go(i)} aria-label={`${label} ${i + 1} of ${count}`} aria-current={i === c.idx ? "true" : undefined}>
            <span className={`dot ${i === c.idx ? "active" : ""}`} />
          </button>
        ))}
      </div>
      <button className="btn btn-primary" onClick={c.next} disabled={c.idx >= count - 1} aria-label={`Next ${label}`}>
        Next →
      </button>
    </div>
  );
}

/* Small diagram per Learn lesson — a picture beats a paragraph. */
function LessonVisual({ i }: { i: number }) {
  const common = { width: "100%", height: 96, viewBox: "0 0 200 64", role: "img" as const, "aria-hidden": true };
  switch (i % 8) {
    case 0: // demand / supply zones
      return (<svg {...common}><rect x="10" y="38" width="180" height="14" fill="rgba(22,163,74,0.25)" /><rect x="10" y="12" width="180" height="14" fill="rgba(220,38,38,0.25)" /><polyline points="10,52 60,52 60,30 110,30 110,18 190,18" fill="none" stroke="#2563eb" strokeWidth="2" /><text x="14" y="48" fontSize="9" fill="#16a34a">Demand zone</text><text x="14" y="22" fontSize="9" fill="#dc2626">Supply zone</text></svg>);
    case 1: // break of structure
      return (<svg {...common}><line x1="10" y1="26" x2="190" y2="26" stroke="#94a3b8" strokeDasharray="4 3" /><polyline points="10,50 70,50 70,34 130,34 130,14 190,14" fill="none" stroke="#16a34a" strokeWidth="2" /><text x="14" y="60" fontSize="9" fill="#64748b">Price breaks above the old high → buyers in control</text></svg>);
    case 2: // risk : reward scale
      return (<svg {...common}><line x1="20" y1="32" x2="180" y2="32" stroke="#94a3b8" strokeWidth="2" /><circle cx="100" cy="32" r="4" fill="#2563eb" /><rect x="30" y="20" width="34" height="24" rx="4" fill="rgba(220,38,38,0.2)" /><rect x="136" y="20" width="34" height="24" rx="4" fill="rgba(22,163,74,0.2)" /><text x="32" y="36" fontSize="10" fill="#dc2626">$1 risk</text><text x="138" y="36" fontSize="10" fill="#16a34a">$2.50</text></svg>);
    case 3: // 1% slice
      return (<svg {...common}><circle cx="100" cy="32" r="26" fill="none" stroke="#e2e8f0" strokeWidth="12" /><circle cx="100" cy="32" r="26" fill="none" stroke="#2563eb" strokeWidth="12" strokeDasharray="1.63 161.7" transform="rotate(-90 100 32)" /><text x="100" y="36" textAnchor="middle" fontSize="11" fontWeight="700" fill="#2563eb">1%</text><text x="140" y="36" fontSize="9" fill="#64748b">max risk / trade</text></svg>);
    case 4: // walk-forward two years
      return (<svg {...common}><rect x="30" y="18" width="60" height="30" rx="4" fill="rgba(37,99,235,0.25)" /><rect x="110" y="18" width="60" height="30" rx="4" fill="rgba(22,163,74,0.25)" /><text x="60" y="36" textAnchor="middle" fontSize="9" fill="#2563eb">Year 1: tune</text><text x="140" y="36" textAnchor="middle" fontSize="9" fill="#16a34a">Year 2: test</text></svg>);
    case 5: // unlock timeline
      return (<svg {...common}><line x1="10" y1="32" x2="190" y2="32" stroke="#94a3b8" strokeWidth="2" />{[40, 85, 130, 175].map((x) => (<circle key={x} cx={x} cy="32" r="6" fill="#d97706" />))}<text x="10" y="56" fontSize="9" fill="#64748b">Dec → Feb: float roughly doubles</text></svg>);
    case 6: // chain links
      return (<svg {...common}><rect x="20" y="20" width="60" height="24" rx="12" fill="none" stroke="#2563eb" strokeWidth="2" /><rect x="120" y="20" width="60" height="24" rx="12" fill="none" stroke="#16a34a" strokeWidth="2" /><line x1="80" y1="32" x2="120" y2="32" stroke="#2563eb" strokeWidth="2" /><text x="50" y="36" textAnchor="middle" fontSize="9" fill="#2563eb">AI leader</text><text x="150" y="36" textAnchor="middle" fontSize="9" fill="#16a34a">Energy</text></svg>);
    default: // paper shield — shield on top, caption below it with clear air, not tucked under the point
      return (<svg width="100%" height={96} viewBox="0 0 200 84" role="img" aria-hidden="true"><path d="M100 4 L128 14 V30 C128 42 116 50 100 54 C84 50 72 42 72 30 V14 Z" fill="rgba(37,99,235,0.15)" stroke="#2563eb" strokeWidth="2" /><text x="100" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="#2563eb">$100k</text><text x="100" y="72" textAnchor="middle" fontSize="9" fill="#64748b">virtual — no real money</text></svg>);
  }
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

/* Entry / stop / target as a labelled strip — the numbers a signal is acted
   on, unmistakable at a glance (UpTicker lesson: a compact screen puts the
   action numbers first, not buried in running text). The zone range lives in
   the line above the strip; the reason below it carries the break of
   structure and the score, not the same numbers a third time. Used by the
   signals cards and the stock detail signal card, so both render the levels
   identically — one source of truth for how levels look. */
function TradeLevels({ entry, stop, target, rr }: { entry: number; stop: number; target: number; rr: number }) {
  const cell = (label: string, value: string, cls: string) => (
    <div className="trade-level">
      <span className="trade-level-label">{label}</span>
      <strong className={cls}>{value}</strong>
    </div>
  );
  return (
    <div className="trade-levels" role="group" aria-label={`Entry $${money(entry)}, stop $${money(stop)}, target $${money(target)}, reward to risk ${rr} to 1`}>
      {cell("Entry", `$${money(entry)}`, "")}
      {cell("Stop", `$${money(stop)}`, "text-danger")}
      {cell("Target", `$${money(target)}`, "text-success")}
      {cell("R:R", `${rr}:1`, "")}
    </div>
  );
}

/* Linkage as a compact badge: the state is the signal; the note explains it
   only when there is a chain to explain. "Standalone" needs no note — the
   old "No chain link — standalone supply/demand setup." repeated identically
   on 18 of 19 cards. */
function LinkageBadge({ linkage }: { linkage: string }) {
  if (linkage === "confirmed") return <span className="badge bg-success">Chain-confirmed</span>;
  if (linkage === "armed") return <span className="badge bg-warning text-dark">Armed</span>;
  if (linkage === "cancelled") return <span className="badge bg-danger">Cancelled</span>;
  return <span className="badge bg-secondary">Standalone</span>;
}

/* Price position across the two zones: demand (green) — mid band (grey) —
   supply (red), with a marker at the price. The two zones never overlap
   (see deriveZones in lib/data.ts), so the mid band is always ≥10% of the
   window range. */
function ZoneLadder({ s }: { s: Stock }) {
  const span = s.supplyHigh - s.demandLow || 1;
  const pct = (v: number) => `${(v / span) * 100}%`;
  const pricePos = Math.min(92, Math.max(8, ((s.price - s.demandLow) / span) * 100));
  const positionText =
    s.price <= s.demandHigh
      ? `Price $${s.price.toFixed(2)} is inside the demand zone.`
      : s.price >= s.supplyLow
        ? `Price $${s.price.toFixed(2)} is inside the supply zone.`
        : `Price $${s.price.toFixed(2)} sits $${(s.price - s.demandHigh).toFixed(2)} above the demand zone and $${(s.supplyLow - s.price).toFixed(2)} below the supply zone.`;
  return (
    <div>
      <div className="position-relative mb-1" style={{ height: 22 }}>
        {/* The badge is clamped inside the ladder: at the true 8%/92% price
            extremes an unclamped centred badge sticks out past the card edge
            at 390px (badge ≈ 70–95px wide on a ~330px ladder). The clamp
            shifts the badge a few px off the exact marker at the extremes;
            the exact price is in the badge and in the text below, and the
            aria-label carries the exact zones. */}
        <span className="badge bg-dark position-absolute text-nowrap" style={{ left: `clamp(48px, ${pricePos}%, calc(100% - 48px))`, transform: "translateX(-50%)" }}>▼ ${s.price.toFixed(2)}</span>
      </div>
      <div className="d-flex" style={{ height: 14 }} role="img" aria-label={`Demand zone $${money(s.demandLow)} to $${money(s.demandHigh)}, supply zone $${money(s.supplyLow)} to $${money(s.supplyHigh)}, price $${s.price.toFixed(2)}`}>
        <div className="bg-success" style={{ width: pct(s.demandHigh - s.demandLow) }} />
        <div className="bg-secondary opacity-25" style={{ width: pct(s.supplyLow - s.demandHigh) }} />
        <div className="bg-danger" style={{ width: pct(s.supplyHigh - s.supplyLow) }} />
      </div>
      <div className="d-flex justify-content-between small text-muted flex-wrap gap-2">
        <span className="text-nowrap">Demand ${money(s.demandLow)}–${money(s.demandHigh)}</span>
        <span className="text-nowrap">Supply ${money(s.supplyLow)}–${money(s.supplyHigh)}</span>
      </div>
      <p className="small text-muted mt-2 mb-0">{positionText}</p>
    </div>
  );
}

/* ---------------- Toasts ---------------- */

interface ToastMsg { id: number; msg: string; kind: "success" | "info" | "danger"; }

function Toasts({ toasts }: { toasts: ToastMsg[] }) {
  return (
    <div className="toast-container position-fixed bottom-0 end-0 p-3" style={{ zIndex: 1080 }} aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast show align-items-center text-bg-${t.kind === "success" ? "success" : t.kind === "danger" ? "danger" : "primary"} border-0 mb-2`} role="status">
          <div className="toast-body">{t.msg}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Sortable tables ---------------- */

type SortApi = { toggle: (k: string) => void; indicator: (k: string) => string };

function useSortable<T>(rows: T[], initialKey: string, initialDir: 1 | -1, accessors: Record<string, (r: T) => string | number>): { sorted: T[] } & SortApi {
  const [key, setKey] = useState(initialKey);
  const [dir, setDir] = useState<1 | -1>(initialDir);
  const sorted = useMemo(() => {
    const acc = accessors[key];
    if (!acc) return rows;
    return [...rows].sort((a, b) => {
      const va = acc(a);
      const vb = acc(b);
      const c = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
      return c * dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, key, dir]);
  const toggle = (k: string) => {
    if (k === key) setDir((d) => (d === 1 ? -1 : 1));
    else { setKey(k); setDir(1); }
  };
  const indicator = (k: string) => (key === k ? (dir === 1 ? " ▲" : " ▼") : "");
  return { sorted, toggle, indicator };
}

function SortTh({ label, k, sort }: { label: string; k: string; sort: SortApi }) {
  return (
    <th>
      <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none sort-th" onClick={() => sort.toggle(k)}>
        {label}
        {sort.indicator(k)}
      </button>
    </th>
  );
}

/* ---------------- Modal (no Bootstrap JS needed) ---------------- */

function Modal({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop-custom" onClick={onClose}>
      <div className="modal-dialog-custom" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-content">
          <div className="modal-header">
            <h2 className="modal-title h5 mb-0">{title}</h2>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>
          <div className="modal-body">{children}</div>
          {footer && <div className="modal-footer">{footer}</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------------- SVG charts (custom, no chart library) ---------------- */

function Gauge({ pct, label, sub }: { pct: number; label: string; sub: string }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const color = pct >= 55 ? "#16a34a" : pct >= 40 ? "#2563eb" : "#dc2626";
  return (
    <div className="d-flex align-items-center gap-3">
      <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`${label}: ${pct}% of the universe in an uptrend`}>
        <circle cx="44" cy="44" r={r} fill="none" stroke="var(--bs-border-color)" strokeWidth="10" />
        <circle cx="44" cy="44" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 44 44)" />
        <text x="44" y="49" textAnchor="middle" className="gauge-text">{pct}%</text>
      </svg>
      <div>
        <p className="mb-1 fw-bold">{label}</p>
        <p className="text-muted small mb-0">{sub}</p>
      </div>
    </div>
  );
}

function Donut({ slices, size = 140 }: { slices: Array<{ label: string; value: number; color: string }>; size?: number }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (total <= 0) return <p className="text-muted small mb-0">Nothing to show yet.</p>;
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="d-flex align-items-center gap-3 flex-wrap">
      <svg width={size} height={size} viewBox="0 0 140 140" role="img" aria-label="Allocation by account">
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--bs-border-color)" strokeWidth="18" />
        {slices.filter((s) => s.value > 0).map((s) => {
          const frac = s.value / total;
          const el = (
            <circle key={s.label} cx="70" cy="70" r={r} fill="none" stroke={s.color} strokeWidth="18"
              strokeDasharray={`${frac * c} ${c}`} strokeDashoffset={-offset * c} transform="rotate(-90 70 70)" />
          );
          offset += frac;
          return el;
        })}
        <text x="70" y="67" textAnchor="middle" className="gauge-text">Holdings</text>
        <text x="70" y="85" textAnchor="middle" className="gauge-sub">by account</text>
      </svg>
      <ul className="list-unstyled mb-0 small">
        {slices.map((s) => (
          <li key={s.label}>
            <span className="donut-dot" style={{ background: s.color }} /> {s.label}: <strong>${s.value.toLocaleString("en-CA", { maximumFractionDigits: 0 })}</strong> ({Math.round((s.value / total) * 100)}%)
          </li>
        ))}
      </ul>
    </div>
  );
}

function PricePath({ symbol, price, height = 180 }: { symbol: string; price: number; height?: number }) {
  const bars = useMemo(() => monthlyBars(symbol, price), [symbol, price]);
  const width = 640;
  const min = Math.min(...bars.map((b) => b.low));
  const max = Math.max(...bars.map((b) => b.high));
  const pts = bars
    .map((b, i) => `${((i / (bars.length - 1)) * width).toFixed(1)},${(height - 24 - ((b.close - min) / (max - min || 1)) * (height - 48)).toFixed(1)}`)
    .join(" ");
  const first = bars[0].close;
  const last = bars[bars.length - 1].close;
  const up = last >= first;
  const chg = ((last - first) / first) * 100;
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-100" role="img" aria-label={`${symbol} monthly price path, November 2024 to November 2026`}>
        <polygon points={`0,${height - 20} ${pts} ${width},${height - 20}`} fill={up ? "rgba(22,163,74,0.12)" : "rgba(220,38,38,0.12)"} />
        <polyline points={pts} fill="none" stroke={up ? "#16a34a" : "#dc2626"} strokeWidth="2" />
      </svg>
      <p className="small text-muted mb-0">
        {symbol} monthly closes, Dec 2024 – Dec 2026: ${first.toFixed(2)} → ${last.toFixed(2)} ({chg >= 0 ? "+" : ""}{chg.toFixed(1)}%). Range ${min.toFixed(2)} – ${max.toFixed(2)}. Price path — not a strategy equity curve.
      </p>
    </div>
  );
}

function ExpectancyBars({ inR, outR }: { inR: number; outR: number }) {
  const max = Math.max(Math.abs(inR), Math.abs(outR), 0.5);
  const row = (v: number, label: string) => (
    <div className="mb-2" key={label}>
      <div className="d-flex justify-content-between small"><span>{label}</span><strong className={v >= 0 ? "text-success" : "text-danger"}>{v.toFixed(2)}R</strong></div>
      <div className="progress" style={{ height: 10 }} role="progressbar" aria-valuenow={v} aria-valuemin={-max} aria-valuemax={max}>
        <div className={`progress-bar ${v >= 0 ? "bg-success" : "bg-danger"}`} style={{ width: `${(Math.abs(v) / max) * 100}%` }} />
      </div>
    </div>
  );
  return (
    <div>
      {row(inR, "Year 1 — tuned (Dec 2024 – Nov 2025)")}
      {row(outR, "Year 2 — untouched (Dec 2025 – Dec 2026)")}
    </div>
  );
}

/* Daily stress: one bar per day's move — worst day in red. Same SVG style as the other diagrams. */
function StressBars({ symbol, price }: { symbol: string; price: number }) {
  const bars = dailyBars(symbol, price, 62);
  const chgs: number[] = [];
  for (let i = 1; i < bars.length; i++) chgs.push(((bars[i].close - bars[i - 1].close) / bars[i - 1].close) * 100);
  const worst = Math.min(...chgs);
  const worstIdx = chgs.indexOf(worst);
  const best = Math.max(...chgs);
  const maxAbs = Math.max(...chgs.map(Math.abs), 0.5);
  const W = 640, H = 90, mid = H / 2;
  const bw = W / chgs.length;
  return (
    <div className="mb-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-100" role="img" aria-label={`Daily moves over ${bars.length} bars; worst day ${worst.toFixed(2)} percent`}>
        <line x1="0" y1={mid} x2={W} y2={mid} stroke="#94a3b8" strokeWidth="1" />
        {chgs.map((c, j) => {
          const h = Math.max(1.5, (Math.abs(c) / maxAbs) * (mid - 10));
          return <rect key={j} x={(j * bw + 1).toFixed(1)} y={c >= 0 ? mid - h : mid} width={Math.max(1, bw - 2)} height={h} fill={j === worstIdx ? "#dc2626" : c >= 0 ? "#16a34a" : "#f59e0b"} rx="1" />;
        })}
      </svg>
      <p className="small text-muted mb-0">Each bar is one day's move ({bars.length} bars, % change). Green up, amber down, red = worst day ({worst.toFixed(2)}%). Best day +{best.toFixed(2)}%.</p>
    </div>
  );
}

/* Time machine: predicted move (dashed blue) vs what actually happened over 3 months (solid). */
function TimeMachineVisual({ predicted, actual }: { predicted: number; actual: number }) {
  const W = 640, H = 90, x0 = 60, x1 = 580, y0 = 56;
  const clamp = (v: number) => Math.max(-32, Math.min(32, v));
  const yP = y0 - clamp(predicted) * 1.1;
  const yA = y0 - clamp(actual) * 1.1;
  const actualColor = actual >= 0 ? "#16a34a" : "#dc2626";
  return (
    <div className="mb-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-100" role="img" aria-label={`Predicted ${predicted} percent over 3 months, actual ${actual} percent`}>
        <line x1="20" y1={y0} x2={620} y2={y0} stroke="#94a3b8" strokeWidth="1" />
        <circle cx={x0} cy={y0} r="4" fill="#2563eb" />
        <text x={x0} y={y0 + 20} textAnchor="middle" fontSize="12" fill="#64748b">As-of date</text>
        <line x1={x0} y1={y0} x2={x1} y2={yP} stroke="#2563eb" strokeWidth="2" strokeDasharray="6 4" />
        <line x1={x0} y1={y0} x2={x1} y2={yA} stroke={actualColor} strokeWidth="2" />
        <circle cx={x1} cy={yP} r="3.5" fill="#2563eb" />
        <circle cx={x1} cy={yA} r="3.5" fill={actualColor} />
      </svg>
      {/* Legend as HTML, not SVG text: inside the 640-wide viewBox the
          legend shrank to ~6px at 390px. HTML stays full-size. */}
      <p className="small mb-1"><span style={{ color: "#2563eb" }}>- - Predicted {predicted >= 0 ? "+" : ""}{predicted}%</span> · <span style={{ color: actualColor }}>— Actual 3m {actual >= 0 ? "+" : ""}{actual}%</span></p>
      <p className="small text-muted mb-0">Dashed blue = predicted from the as-of date; solid = what actually happened over the next 3 months.</p>
    </div>
  );
}

/* Closed-loop: in-sample vs out-of-sample error per iteration — iteration 4's
   out-of-sample bar turns red, the rollback the table describes. */
function LoopVisual({ rows }: { rows: Array<{ iteration: number; inSampleError: number; outSampleError: number; action: string }> }) {
  const max = Math.max(...rows.flatMap((r) => [r.inSampleError, r.outSampleError]), 1);
  const W = 640, H = 96, base = 78;
  const groupW = W / rows.length;
  const barW = 34;
  return (
    <div className="mb-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-100" role="img" aria-label={`Out-of-sample error by iteration: ${rows.map((r) => `iteration ${r.iteration}, ${r.outSampleError}`).join("; ")}`}>
        <line x1="0" y1={base} x2={W} y2={base} stroke="#94a3b8" strokeWidth="1" />
        {rows.map((r, j) => {
          const cx = groupW * j + groupW / 2;
          const inH = (r.inSampleError / max) * 56;
          const outH = (r.outSampleError / max) * 56;
          const rolledBack = /ROLLED BACK/.test(r.action);
          return (
            <g key={r.iteration}>
              <rect x={cx - barW - 4} y={base - inH} width={barW} height={inH} fill="#2563eb" rx="2" />
              <rect x={cx + 4} y={base - outH} width={barW} height={outH} fill={rolledBack ? "#dc2626" : "#16a34a"} rx="2" />
              <text x={cx - 4 - barW / 2} y={base - inH - 4} textAnchor="middle" fontSize="10" fill="#2563eb">{r.inSampleError}</text>
              <text x={cx + 4 + barW / 2} y={base - outH - 4} textAnchor="middle" fontSize="10" fill={rolledBack ? "#dc2626" : "#16a34a"}>{r.outSampleError}</text>
              <text x={cx} y={base + 14} textAnchor="middle" fontSize="12" fill="#64748b">Iter {r.iteration}</text>
            </g>
          );
        })}
      </svg>
      {/* Legend as HTML, not SVG text: inside the 640-wide viewBox the
          legend shrank to ~6px at 390px. HTML stays full-size. */}
      <p className="small mb-1"><span style={{ color: "#2563eb" }}>■ In-sample error</span> · <span className="text-success">■ Out-of-sample error</span> · <span className="text-danger">■ Rolled back</span></p>
      <p className="small text-muted mb-0">Errors shrink as the loop re-tunes — until iteration 4, where out-of-sample error jumps and the change is rolled back.</p>
    </div>
  );
}

function VerdictBar({ pass, watch, fail }: { pass: number; watch: number; fail: number }) {
  const total = pass + watch + fail || 1;
  return (
    <div>
      <div className="progress" style={{ height: 12 }} role="img" aria-label={`${pass} pass, ${watch} watch, ${fail} fail across the 10 backtest stocks`}>
        <div className="progress-bar bg-success" style={{ width: `${(pass / total) * 100}%` }} />
        <div className="progress-bar bg-warning" style={{ width: `${(watch / total) * 100}%` }} />
        <div className="progress-bar bg-danger" style={{ width: `${(fail / total) * 100}%` }} />
      </div>
      <p className="small text-muted mt-1 mb-0">
        <span className="text-success">● {pass} pass</span> · <span className="text-warning-emphasis">● {watch} watch</span> · <span className="text-danger">● {fail} fail</span> — across the 10 backtest stocks for this strategy.
      </p>
    </div>
  );
}

type View =
  | "home" | "top20" | "top500" | "signals" | "supply" | "chain" | "backtest"
  | "paper" | "portfolio" | "calendar" | "journal" | "robo" | "learn" | "stock";

const NAV: Array<{ id: View; label: string }> = [
  { id: "home", label: "Home" },
  { id: "top20", label: "Top 20 Sample Screen (Dec 24)" },
  { id: "top500", label: "Top 500 Sample Ranking (Dec 24)" },
  { id: "signals", label: "Sample Signals (Dec 24)" },
  { id: "supply", label: "Supply & Demand (Sample)" },
  { id: "chain", label: "Linkage & Power-Chain (Sample)" },
  { id: "backtest", label: "Backtest & Time Machine (Sample)" },
  { id: "paper", label: "Paper Trading" },
  { id: "portfolio", label: "Portfolio" },
  { id: "calendar", label: "Sample Calendar" },
  { id: "journal", label: "Journal" },
  { id: "robo", label: "Robo Illustration (Not Advice)" },
  { id: "learn", label: "Learn & Brokers" },
];

const DEFAULT_JOURNAL: JournalEntry[] = [
  { id: "j1", date: "2026-12-18", symbol: "NVDA", action: "Paper buy — demand zone", reason: "Paper buy — demand zone after a break of structure", outcome: "Open", lesson: "Waited for the retest instead of chasing the breakout." },
  { id: "j2", date: "2026-12-16", symbol: "META", action: "Paper short stopped out", reason: "Mean-reversion short into strength", outcome: "−$242.88 (−0.24% of account)", lesson: "Mean reversion fails in a trending tape — the backtest said so, and the trade proved it." },
];

const DEMO_HOLDINGS: Position[] = [
  { symbol: "NVDA", shares: 12.5, avgCost: 171.2, account: "TFSA" },
  { symbol: "MSFT", shares: 8, avgCost: 441.0, account: "RRSP" },
  { symbol: "XOM", shares: 25, avgCost: 138.4, account: "Non-registered" },
  { symbol: "SHOP", shares: 15, avgCost: 162.0, account: "TFSA" },
  { symbol: "ENB", shares: 40, avgCost: 58.9, account: "Non-registered" },
];

/* ANT unlock chart data — derived from ANT_UNLOCKS (lib/data.ts), never a
   second hard-coded copy: the old inline array duplicated the dates, sizes
   and scale max and could drift from the list below the chart. "303M
   shares" → 303, "~1.7B shares" → 1700; "Dec 15, 2026" → "Dec 15". */
function antUnlockChart(): Array<{ d: string; v: number; label: string }> {
  return ANT_UNLOCKS.map((u) => {
    const m = u.shares.match(/~?([\d.]+)\s*([MB])/);
    const v = m ? parseFloat(m[1]) * (m[2] === "B" ? 1000 : 1) : 0;
    return {
      d: u.date.replace(/,?\s*\d{4}$/, ""),
      v,
      label: v >= 1000 ? `${(v / 1000).toFixed(1)}B` : `${v}M`,
    };
  });
}

/* The app itself. Lives at /app — the landing page at / is the front door
   (see app/page.tsx). Nothing in here changed for the landing move except
   the import above and this name. */
export default function InvestEasyApp() {
  const [mounted, setMounted] = useState(false);
  const [view, setViewState] = useState<View>("home");
  const [mode, setMode] = useState<Mode>("personal");
  const [theme, setTheme] = useState<"auto" | "light" | "dark">("auto");
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [modal, setModal] = useState<null | "buy" | "gtt" | "rule" | "journal">(null);
  const [watchlist, setWatchlist] = useState<string[]>(["NVDA", "MSFT", "ANT", "XOM"]);
  const [holdings] = useState<Position[]>(DEMO_HOLDINGS);
  const [cash, setCash] = useState(100000);
  const [positions, setPositions] = useState<Position[]>([]);
  const [gtts, setGtts] = useState<GttOrder[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>(DEFAULT_JOURNAL);
  const [buySymbol, setBuySymbol] = useState("NVDA");
  const [buyAmount, setBuyAmount] = useState("1000");
  const [buyAccount, setBuyAccount] = useState<Position["account"]>("TFSA");
  const [buyErr, setBuyErr] = useState("");
  const [gttSymbol, setGttSymbol] = useState("NVDA");
  const [gttTrigger, setGttTrigger] = useState("200");
  const [gttTarget, setGttTarget] = useState("230");
  const [gttStop, setGttStop] = useState("175");
  const [gttErr, setGttErr] = useState("");
  const [basket, setBasket] = useState<string[]>(["NVDA", "XOM", "NEE"]);
  const [sdConfig, setSdConfig] = useState(JSON.stringify(SD_DEFAULT_CONFIG, null, 2));
  const [sdMsg, setSdMsg] = useState("");
  const [btStrategy, setBtStrategy] = useState("trend-following");
  const [btSymbol, setBtSymbol] = useState("NVDA");
  const [btRunning, setBtRunning] = useState(false);
  const [btProgress, setBtProgress] = useState(0);
  const [btVerdict, setBtVerdict] = useState("all");
  const [tmDate, setTmDate] = useState("2026-06-01");
  const [tmSymbol, setTmSymbol] = useState("NVDA");
  const [replayIdx, setReplayIdx] = useState(0);
  const [replaySymbol, setReplaySymbol] = useState("NVDA");
  const [chainSim, setChainSim] = useState<Record<string, string>>({});
  // Simulated chain state: the simulation rewrites the chain's badge + steps,
  // not just the note. Resetting clears it back to the sample chain.
  const [chainSimState, setChainSimState] = useState<Record<string, { status: PowerChain["status"]; steps: PowerChain["steps"] }>>({});
  const [recomputedAt, setRecomputedAt] = useState<string>("");
  // Search / filter state
  const [topSearch, setTopSearch] = useState("");
  const [topZone, setTopZone] = useState("all");
  const [top500Search, setTop500Search] = useState("");
  const [top500Page, setTop500Page] = useState(0);
  const [sigSearch, setSigSearch] = useState("");
  const [sdSearch, setSdSearch] = useState("");
  // Stock detail view: opened by clicking a symbol anywhere; detailFrom is
  // where Back returns to.
  const [detailSymbol, setDetailSymbol] = useState<string | null>(null);
  const [detailFrom, setDetailFrom] = useState<View>("home");
  // Hash deep links: every view is shareable/restorable (#top500, #signals,
  // #stock/NVDA...). Nav updates the hash (pushState, no scroll jump);
  // Back/forward + reload restore via hashchange/mount parse. Invalid
  // hashes fall back to Home and are corrected in place.
  // True only when the stock detail was opened by an in-app click, so its
  // Back button can consume that history entry (history.back) instead of
  // pushing a fresh one — pushing made browser Back loop back into the
  // stock, so Back felt dead. Deep-linked stock views have no in-app
  // entry to consume and fall back to setView(detailFrom).
  const stockOpenedInAppRef = useRef(false);
  function setView(v: View, symbol?: string) {
    setViewState(v);
    try {
      const target = hashForView(v, symbol ?? detailSymbol);
      const current = window.location.hash;
      // Never push a duplicate entry for the view already showing (incl.
      // plain /app == Home): each duplicate made one browser Back press
      // appear dead, staying on the same view. Canonicalise in place.
      if (target === current || (target === "#home" && current === "")) {
        window.history.replaceState(null, "", target);
      } else {
        window.history.pushState(null, "", target);
      }
      // A view change starts at its heading, wherever the previous view
      // was scrolled to (deep Top 500 scroll used to carry into Signals).
      // behavior:"instant" — CSS smooth-scroll otherwise animates the
      // reset over ~1s and the new view appears mid-scroll.
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } catch { /* SSR/no-op */ }
  }
  function backFromStock() {
    if (stockOpenedInAppRef.current) {
      stockOpenedInAppRef.current = false;
      window.history.back();
    } else {
      setView(detailFrom);
    }
  }
  useEffect(() => {
    const applyHash = () => {
      const parsed = parseHash(window.location.hash);
      if (!parsed.valid) window.history.replaceState(null, "", "#home");
      if (parsed.view === "stock" && parsed.symbol) setDetailSymbol(parsed.symbol);
      setViewState(parsed.view as View);
      // Back/Forward/manual hash restore also lands on the view heading;
      // a restored deep scroll position made Back look like it did
      // nothing. (Landing-page anchors are a different page — unaffected.)
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    // The app owns scroll position per view (top on every view change);
    // browser auto-restoration on Back/Forward overrode that and landed
    // mid-page, making Back look dead. Hand it back on unmount so the
    // landing page keeps normal anchor/Back scroll behaviour.
    try { window.history.scrollRestoration = "manual"; } catch { /* older browser */ }
    return () => {
      window.removeEventListener("hashchange", applyHash);
      try { window.history.scrollRestoration = "auto"; } catch { /* older browser */ }
    };
  }, []);
  const [calKind, setCalKind] = useState("all");
  const [calImpact, setCalImpact] = useState("all");
  const [jSearch, setJSearch] = useState("");
  const [pfAccount, setPfAccount] = useState("all");
  // Rule builder (modal) state
  const [rbWhen, setRbWhen] = useState("Price enters a demand zone");
  const [rbAnd, setRbAnd] = useState("and R:R ≥ 2.5");
  const [rbThen, setRbThen] = useState("then paper-buy $1,000");
  // Journal (modal) state
  const [jSymbol, setJSymbol] = useState("");
  const [jAction, setJAction] = useState("");
  const [jReason, setJReason] = useState("");
  const [jOutcome, setJOutcome] = useState("");
  const [jLesson, setJLesson] = useState("");
  // One-thing-at-a-time carousels: Learn lessons + Backtest deep-dives.
  const learnCarousel = useCarousel(LEARN_LESSONS.length);
  const btCarousel = useCarousel(4);

  const stocks = useMemo(() => buildStocks(), []);
  const top20 = useMemo(() => stocks.slice(0, 20), [stocks]);
  const regime = useMemo(() => computeRegime(stocks), [stocks]);
  const signals = useMemo(() => todaysSignals(stocks, regime.label), [stocks, regime.label]);
  const chains = useMemo(() => powerChains(stocks), [stocks]);
  const lossCheck = useMemo(() => lossLimitCheck(), []);
  const robo = useMemo(() => roboAllocation(stocks, regime.label), [stocks, regime.label]);
  const priceOf = (s: string) => stocks.find((x) => x.symbol === s)?.price ?? 0;
  const uptrendPct = useMemo(() => Math.round((stocks.filter((s) => s.trend === "up").length / stocks.length) * 100), [stocks]);

  function pushToast(msg: string, kind: ToastMsg["kind"] = "success") {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }

  const mobileNavRef = useRef<HTMLElement | null>(null);
  // ProtoPie lesson: the active section must always be visible in the
  // horizontal mobile nav — after every view change, scroll the active
  // button into the centre of the strip (it used to sit off-screen at the
  // far end, so the nav gave no visible sign of where you were).
  useEffect(() => {
    mobileNavRef.current?.querySelector<HTMLElement>(".btn-primary")?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [view]);

  useEffect(() => {
    setMounted(true);
    try {
      // Isolation: production keeps the legacy keys; Preview/Development
      // get their own namespace; ambiguous env fails closed (null key =
      // read/write nothing, fresh paper account in memory only).
      const paperKey = storageKey("investeasy-paper");
      const raw = paperKey ? localStorage.getItem(paperKey) : null;
      if (raw) {
        const p = JSON.parse(raw);
        // Stored JSON is untrusted (2026-12-26): entry-level checks so
        // a corrupted position/GTT/journal row cannot NaN the account
        // value or crash a view. Well-typed entries load unchanged.
        const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
        if (fin(p.cash)) setCash(p.cash);
        if (Array.isArray(p.positions)) setPositions(p.positions.filter((x: Position) =>
          !!x && typeof x.symbol === "string" && fin(x.shares) && fin(x.avgCost) &&
          ["TFSA", "RRSP", "Non-registered", "IRA"].includes(x.account)));
        if (Array.isArray(p.gtts)) setGtts(p.gtts.filter((g: GttOrder) =>
          !!g && typeof g.symbol === "string" && fin(g.trigger) && fin(g.target) &&
          fin(g.stop) && fin(g.shares) && typeof g.status === "string"));
        if (Array.isArray(p.journal)) setJournal(p.journal.filter((j: JournalEntry) =>
          !!j && typeof j.id === "string" && typeof j.symbol === "string" &&
          typeof j.action === "string"));
        if (Array.isArray(p.watchlist)) setWatchlist(p.watchlist.filter((x: unknown) => typeof x === "string"));
      }
      const themeKey = storageKey("investeasy-theme");
      const savedTheme = themeKey ? localStorage.getItem(themeKey) : null;
      if (savedTheme === "light" || savedTheme === "dark" || savedTheme === "auto") setTheme(savedTheme);
    } catch { /* fresh start */ }
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const paperKey = storageKey("investeasy-paper");
    if (!paperKey) return; // ambiguous env: fail closed, persist nothing
    try {
      localStorage.setItem(paperKey, JSON.stringify({ cash, positions, gtts, journal, watchlist }));
    } catch { /* storage full/unavailable — app still works in memory */ }
  }, [cash, positions, gtts, journal, watchlist, mounted]);

  useEffect(() => {
    const apply = () => {
      const resolved = theme === "auto" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
      document.documentElement.setAttribute("data-bs-theme", resolved);
      const themeKey = storageKey("investeasy-theme");
      if (themeKey) { try { localStorage.setItem(themeKey, theme); } catch { /* ignore */ } }
    };
    apply();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  // Backtest run progress: animates while a new strategy/stock run "computes".
  useEffect(() => {
    setBtRunning(true);
    setBtProgress(0);
    const iv = setInterval(() => setBtProgress((p) => Math.min(100, p + 20)), 120);
    const to = setTimeout(() => { setBtRunning(false); setBtProgress(100); clearInterval(iv); }, 720);
    return () => { clearInterval(iv); clearTimeout(to); };
  }, [btStrategy, btSymbol]);

  const portfolioValue = positions.reduce((a, p) => a + p.shares * priceOf(p.symbol), 0);
  const accountValue = cash + portfolioValue;

  function paperBuy(symbol: string, usdAmount: number, account: Position["account"], quiet = false) {
    const price = priceOf(symbol);
    if (!price || usdAmount <= 0) { if (!quiet) pushToast("Enter a valid amount.", "danger"); return false; }
    if (usdAmount > cash) { if (!quiet) pushToast(`Not enough paper cash — $${usdAmount.toFixed(2)} requested, $${cash.toFixed(2)} available.`, "danger"); return false; }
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
    if (!quiet) pushToast(`Paper buy: ${shares.toFixed(4)} shares of ${symbol} at $${price.toFixed(2)} in ${account} — $${usdAmount.toFixed(2)}. No live order placed.`);
    return true;
  }

  function paperSell(symbol: string, account: Position["account"]) {
    const pos = positions.find((p) => p.symbol === symbol && p.account === account);
    if (!pos) return;
    const proceeds = pos.shares * priceOf(symbol);
    setCash((c) => c + proceeds);
    setPositions((prev) => prev.filter((p) => !(p.symbol === symbol && p.account === account)));
    const pnl = proceeds - pos.shares * pos.avgCost;
    pushToast(`Paper sell: ${symbol} in ${account} — proceeds $${proceeds.toFixed(2)}, P&L ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(2)}.`);
  }

  function addGtt() {
    const trigger = parseFloat(gttTrigger), target = parseFloat(gttTarget), stop = parseFloat(gttStop);
    if (!gttSymbol || isNaN(trigger) || isNaN(target) || isNaN(stop)) { setGttErr("Fill in trigger, target and stop for the GTT order."); return; }
    const price = priceOf(gttSymbol);
    const shares = price ? 1000 / price : 0;
    setGtts((prev) => [...prev, { id: `gtt-${Date.now()}`, symbol: gttSymbol, trigger, target, stop, shares, status: "standing", created: new Date().toISOString().slice(0, 10) }]);
    setGttErr("");
    setModal(null);
    pushToast(`GTT standing trigger set on ${gttSymbol}: fires at $${trigger.toFixed(2)}, then target $${target.toFixed(2)} / stop $${stop.toFixed(2)} (OCO). Standing up to 1 year. Paper only.`);
  }

  function toggleWatch(symbol: string) {
    setWatchlist((w) => {
      const next = w.includes(symbol) ? w.filter((s) => s !== symbol) : [...w, symbol];
      pushToast(w.includes(symbol) ? `${symbol} removed from your watchlist.` : `${symbol} added to your watchlist.`, "info");
      return next;
    });
  }

  function openStock(symbol: string, from: View) {
    setDetailSymbol(symbol);
    setDetailFrom(from);
    stockOpenedInAppRef.current = true;
    setView("stock", symbol);
  }

  const heldSymbols = new Set(holdings.map((h) => h.symbol));
  const replayBars = useMemo(() => monthlyBars(replaySymbol, priceOf(replaySymbol)), [replaySymbol, stocks]);
  const replayBar = replayBars[Math.min(replayIdx, replayBars.length - 1)];

  const filteredTop = top20.filter((s) => {
    const q = topSearch.trim().toLowerCase();
    const matchesQ = !q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.sector.toLowerCase().includes(q);
    const matchesZone = topZone === "all" || s.zone === topZone;
    return matchesQ && matchesZone;
  });
  // Full Top 500 sample ranking: the same ranked universe, searchable + paginated (50/page).
  const filteredTop500 = stocks.filter((s) => {
    const q = top500Search.trim().toLowerCase();
    return !q || s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.sector.toLowerCase().includes(q);
  });
  const top500Sort = useSortable(filteredTop500, "score", -1, {
    rank: (s) => stocks.indexOf(s) + 1,
    symbol: (s) => s.symbol,
    price: (s) => s.price,
    score: (s) => s.score,
    rsi: (s) => s.rsi,
    trend: (s) => s.trend,
  });
  const TOP500_PAGE_SIZE = 50;
  const top500PageCount = Math.max(1, Math.ceil(top500Sort.sorted.length / TOP500_PAGE_SIZE));
  const top500PageSafe = Math.min(top500Page, top500PageCount - 1);
  const top500PageRows = top500Sort.sorted.slice(top500PageSafe * TOP500_PAGE_SIZE, top500PageSafe * TOP500_PAGE_SIZE + TOP500_PAGE_SIZE);
  // Chains as displayed: a running simulation overrides badge + steps until reset.
  // The intro line (reason) is overridden too, so a simulated chain never still
  // describes its sample state; reset deletes the sim entry and the sample reason returns.
  const displayChains = chains.map((c) => {
    const sim = chainSimState[c.id];
    return sim ? { ...c, status: sim.status, steps: sim.steps, reason: sim.status === "confirmed"
      ? `Simulated: ${c.leader} confirmed in the simulation — followers fired on their own confirmation (paper). Sample chain state is unchanged; reset to return to it.`
      : `Simulated: ${c.leader} failed in the simulation — the chain cancelled before any follower fired (paper). Sample chain state is unchanged; reset to return to it.` } : c;
  });
  const topSort = useSortable(filteredTop, "score", -1, {
    rank: (s) => stocks.indexOf(s) + 1,
    symbol: (s) => s.symbol,
    price: (s) => s.price,
    score: (s) => s.score,
    rsi: (s) => s.rsi,
    trend: (s) => s.trend,
  });
  const filteredSignals = signals.filter((s) => {
    const q = sigSearch.trim().toLowerCase();
    return !q || s.symbol.toLowerCase().includes(q);
  });
  const sigLinkageCounts = {
    confirmed: signals.filter((s) => s.linkage === "confirmed").length,
    armed: signals.filter((s) => s.linkage === "armed").length,
    none: signals.filter((s) => s.linkage === "none" || s.linkage === "cancelled").length,
  };

  // S&D search covers the whole 500-stock universe, not just the Top 20:
  // with an empty search the table shows the Top 20 (as before); typing
  // searches all 500 by symbol, name or sector. (Dec 4 bug: the search
  // only filtered the Top 20, so MSFT, CVX and XOM returned "No zones
  // match" even though their zones exist.)
  const sdQuery = sdSearch.trim().toLowerCase();
  const sdRows = (sdQuery ? stocks : top20).filter((s) => !sdQuery || s.symbol.toLowerCase().includes(sdQuery) || s.name.toLowerCase().includes(sdQuery) || s.sector.toLowerCase().includes(sdQuery));
  // Stock detail view: the stock the user clicked, its live signal (if any),
  // and the label Back returns to.
  const detailStock = detailSymbol ? stocks.find((s) => s.symbol === detailSymbol) ?? null : null;
  const detailSignal = detailSymbol ? signals.find((g) => g.symbol === detailSymbol) ?? null : null;
  const detailFromLabel = NAV.find((n) => n.id === detailFrom)?.label ?? "Home";
  const sdSort = useSortable(sdRows, "sdSetup", -1, {
    symbol: (s) => s.symbol,
    price: (s) => s.price,
    sdSetup: (s) => s.sdSetup,
  });
  const btRows = BACKTEST_STOCKS.map((sym) => ({ sym, r: backtestStrategy(btStrategy, sym, priceOf(sym)) }));
  const btVerdictRows = btRows.filter((x) => btVerdict === "all" || x.r.verdict === btVerdict);
  const btSort = useSortable(btVerdictRows, "totalReturnPct", -1, {
    sym: (x) => x.sym,
    totalReturnPct: (x) => x.r.totalReturnPct,
    maxDrawdownPct: (x) => x.r.maxDrawdownPct,
    winRatePct: (x) => x.r.winRatePct,
    expectancyR: (x) => x.r.expectancyR,
  });
  const btCounts = {
    pass: btRows.filter((x) => x.r.verdict === "pass").length,
    watch: btRows.filter((x) => x.r.verdict === "watch").length,
    fail: btRows.filter((x) => x.r.verdict === "fail").length,
  };
  const pfRows = [
    ...holdings.map((h) => ({ key: `${h.symbol}-${h.account}`, symbol: h.symbol, shares: h.shares, avgCost: h.avgCost, price: priceOf(h.symbol), value: h.shares * priceOf(h.symbol), account: h.account, paper: false })),
    ...positions.map((p) => ({ key: `paper-${p.symbol}-${p.account}`, symbol: p.symbol, shares: p.shares, avgCost: p.avgCost, price: priceOf(p.symbol), value: p.shares * priceOf(p.symbol), account: p.account, paper: true })),
  ].filter((r) => pfAccount === "all" || r.account === pfAccount);
  const pfSort = useSortable(pfRows, "value", -1, {
    symbol: (r) => r.symbol,
    shares: (r) => r.shares,
    value: (r) => r.value,
    account: (r) => r.account,
  });
  const pfByAccount = (["TFSA", "RRSP", "Non-registered", "IRA"] as const).map((a, i) => ({
    label: a,
    value: pfRows.filter((r) => r.account === a).reduce((sum, r) => sum + r.value, 0),
    color: ["#2563eb", "#16a34a", "#d97706", "#7c3aed"][i],
  }));
  // Console report uses the same holdings set as the table (demo + paper,
  // honouring the account filter) so the two totals always agree.
  const pfConsoleTotalUsd = pfRows.reduce((sum, r) => sum + r.value, 0);
  const jRows = journal.filter((j) => {
    const q = jSearch.trim().toLowerCase();
    return !q || j.symbol.toLowerCase().includes(q) || j.action.toLowerCase().includes(q) || j.lesson.toLowerCase().includes(q);
  });
  const jSort = useSortable(jRows, "date", -1, {
    date: (j) => j.date,
    symbol: (j) => j.symbol,
  });
  const calRows = CALENDAR_EVENTS.filter((e) => (calKind === "all" || e.kind === calKind) && (calImpact === "all" || e.impact === calImpact));
  const calSort = useSortable(calRows, "date", 1, {
    date: (e) => Date.parse(e.date), // chronological, not alphabetical on the display string
    title: (e) => e.title,
    kind: (e) => e.kind,
    impact: (e) => e.impact,
  });

  // Genie context: the app's own sample/paper state, passed to the Genie panel.
  // Genie answers from this — never from invented numbers.
  const genieCtx: GenieContext = useMemo(() => ({
    stocks,
    signals,
    loading: false,
    dataAsOf: DATA_AS_OF,
    regimeLabel: regime.label,
    regimeDetail: regime.detail,
    uptrendPct,
    minRR: MIN_RR_DEFAULT,
    watchlist,
    holdings,
    paperCash: cash,
    paperPositions: positions,
    accountValue,
    gtts,
    journal,
    robo,
    chains: displayChains,
    calendar: CALENDAR_EVENTS,
    lossCheck,
    ruleExample: `${rbWhen} ${rbAnd}, ${rbThen}`,
    backtest: (strategy, symbol) => backtestStrategy(strategy, symbol, priceOf(symbol)),
    walkForward: (strategy, symbol) => walkForward(strategy, symbol, priceOf(symbol)),
    dailyStress: (symbol) => dailyStress(symbol, priceOf(symbol)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [stocks, signals, regime, uptrendPct, watchlist, holdings, cash, positions, accountValue, gtts, journal, robo, displayChains, lossCheck, rbWhen, rbAnd, rbThen]);

  const openBuyModal = (symbol: string, amount: string) => {
    setBuySymbol(symbol);
    setBuyAmount(amount);
    setBuyErr("");
    setModal("buy");
  };

  const themeLabel = theme === "auto" ? "Auto" : theme === "dark" ? "Dark" : "Light";
  const cycleTheme = () => setTheme((t) => (t === "auto" ? "light" : t === "light" ? "dark" : "auto"));

  return (
    <div className="app-shell">
      <aside className="app-sidebar no-print" aria-label="Main navigation">
        <button type="button" className="sidebar-brand brand-home-button" aria-label="InvestEasy home" onClick={(e) => handleBrandHomeClick(e, "/app", () => setView("home"))}>InvestEasy</button>
        <p className="sidebar-tag small text-muted">Beta · US + Canada · Top 500 sample · Paper-only</p>
        <nav className="d-flex flex-column gap-1">
          {NAV.map((n) => (
            <button key={n.id} className={`sidebar-link ${view === n.id ? "active" : ""}`} onClick={() => setView(n.id)} aria-current={view === n.id ? "page" : undefined}>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot small text-muted">
          <p className="mb-1">Paper account: <strong>${accountValue.toLocaleString("en-CA", { maximumFractionDigits: 0 })}</strong></p>
          <p className="mb-0">Facilitator tool, never advice. <span suppressHydrationWarning>{staleSampleBanner()}</span>.</p>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar no-print sticky-top">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button type="button" className="app-brand-mobile brand-home-button d-lg-none me-1" aria-label="InvestEasy home" onClick={(e) => handleBrandHomeClick(e, "/app", () => setView("home"))}>InvestEasy</button>
            <span className="badge bg-warning text-dark">Beta</span>
            <span className="badge bg-success">Paper-only</span>
            <span className="badge bg-primary d-none d-md-inline">US + Canada</span>
            <span className="text-muted small topbar-stale" suppressHydrationWarning>{staleSampleBanner()} · never advice</span>
            <div className="ms-auto d-flex align-items-center gap-2 flex-wrap topbar-controls">
              <button className="btn btn-sm btn-outline-secondary" onClick={cycleTheme} aria-label="Cycle colour theme" title="Cycle theme: Auto → Light → Dark">
                Theme: {themeLabel}
              </button>
              <div className="btn-group" role="group" aria-label="Mode">
                <button className={`btn btn-sm ${mode === "personal" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setMode("personal")}>Personal</button>
                <button className={`btn btn-sm ${mode === "shared" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setMode("shared")}>Shared</button>
              </div>
            </div>
          </div>
        </header>

        <nav ref={mobileNavRef} className="mobile-nav no-print d-lg-none" aria-label="Sections">
          {NAV.map((n) => (
            <button key={n.id} className={`btn btn-sm ${view === n.id ? "btn-primary" : "btn-outline-secondary"} flex-shrink-0`} onClick={() => setView(n.id)} aria-current={view === n.id ? "page" : undefined}>
              {n.label}
            </button>
          ))}
        </nav>

        <main className="container-fluid py-4 app-content">
          {view === "home" && (
            <section>
              <div className="mobile-photo-band" role="img" aria-label="Investor checking stock charts on a monitor" />
              <div className="hero p-4 p-md-5 mb-3 text-center">
                <h1 className="h2 mb-2">InvestEasy</h1>
                <p className="lead mb-2">US &amp; Canada stocks, ranked — Top 20 sample screen + supply &amp; demand. Practise on paper, never advice.</p>
                <p className="mb-2">Start with the Top 20 sample screen (Dec 24 snapshot — frozen, paper-only, never advice).</p>
                <p className="mb-3">NYSE, Nasdaq &amp; TSX — 500 stocks in the frozen sample. No Indian stocks here: those live in <a className="text-white fw-bold" href="https://indiainvest.vercel.app/" rel="noreferrer">IndiaInvest</a>. No strategy lab here either: that&apos;s <a className="text-white fw-bold" href="https://pilotfolio.vercel.app/" rel="noreferrer">Strategy Lab (Pilotfolio)</a>.</p>
                <button className="btn btn-light btn-lg px-4 fw-bold" onClick={() => setView("top20")}>Get started →</button>
                <p className="small mt-3 mb-0 opacity-75">Signals only — not advice. Paper trading only; no live orders, ever.</p>
              </div>

              <h2 className="h6 text-muted mt-4 mb-2">How it works — 3 steps</h2>
              <div className="row g-3 mb-3">
                <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><p className="h4 mb-1">1</p><h3 className="h6">See the Top 20 Sample Screen</h3><p className="text-muted small mb-2">The head of the US + Canada Top 500 sample, ranked by one composite score — not a buy list.</p><button className="btn btn-sm btn-primary" onClick={() => setView("top20")}>Top 20 Sample Screen →</button></div></div></div>
                <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><p className="h4 mb-1">2</p><h3 className="h6">Check the signal</h3><p className="text-muted small mb-2">Demand zone, break of structure, entry / stop / target at R:R 2.5:1 — the rule basis is shown.</p><button className="btn btn-sm btn-primary" onClick={() => setView("signals")}>Sample Signals (Dec 24) →</button></div></div></div>
                <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><p className="h4 mb-1">3</p><h3 className="h6">Practise it — paper only</h3><p className="text-muted small mb-2">Virtual $100k. No broker, no live order, ever. Judge the idea on its paper record.</p><button className="btn btn-sm btn-success" onClick={() => setView("paper")}>Paper trading →</button></div></div></div>
              </div>

              <h2 className="h6 text-muted mt-4 mb-2">Which app is which</h2>
              <div className="row g-3 mb-3">
                <div className="col-md-4"><div className="card h-100 border-primary"><div className="card-body"><h3 className="h6">InvestEasy — you are here</h3><p className="text-muted small mb-0">US + Canada stocks. Signature: Top 20 sample screen + supply &amp; demand zones, Power-Chain triggers, $100k paper trading, TFSA/RRSP tracking.</p></div></div></div>
                <div className="col-md-4"><div className="card h-100"><div className="card-body"><h3 className="h6">IndiaInvest — India only</h3><p className="text-muted small mb-2">NSE NIFTY 50/500 and BSE stocks, ranked signals, paper trading in ₹. No US or Canadian stocks.</p><a className="btn btn-sm btn-outline-secondary" href="https://indiainvest.vercel.app/" rel="noreferrer">Open IndiaInvest →</a></div></div></div>
                <div className="col-md-4"><div className="card h-100"><div className="card-body"><h3 className="h6">Strategy Lab — strategies</h3><p className="text-muted small mb-2">Pilotfolio: six AI-model strategies, leaderboard, 2-year History Lab. For testing strategies, not picking single stocks.</p><a className="btn btn-sm btn-outline-secondary" href="https://pilotfolio.vercel.app/" rel="noreferrer">Open Strategy Lab →</a></div></div></div>
              </div>

              <h2 className="h6 text-muted mt-4 mb-2">At a glance</h2>
              <div className="row g-3 mb-3">
                <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><h2 className="h6">Market regime (sample)</h2><StaleBadge /><Gauge pct={uptrendPct} label={regime.label} sub={regime.detail} /></div></div></div>
                <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><h2 className="h6">Paper account (sample-priced)</h2><StaleBadge /><p className="mb-1 fw-bold">${moneyGrouped(accountValue)} <small className="text-muted">(${(accountValue * FX_CAD_PER_USD).toLocaleString("en-CA", { maximumFractionDigits: 0 })} CAD)</small></p><p className="text-muted small mb-2">Cash ${moneyGrouped(cash)} · Virtual $100k start</p><button className="btn btn-sm btn-success" onClick={() => setView("paper")}>Open paper trading →</button></div></div></div>
                <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><h2 className="h6">Sample signals (Dec 24)</h2><StaleBadge /><p className="mb-1 fw-bold">{signals.length} sample setups from the Top 500 — frozen snapshot, not advice</p>
                  {/* Bar height 22px with the count inside any segment wide
                      enough to hold it (≥5%): the benchmark wants a visible
                      value on every bar segment, and the old 10px bar showed
                      only grey — the counts lived in the line below. The 0
                      segment has no width to label; the line below still
                      states all three counts. */}
                  <div className="progress mb-1" style={{ height: 22 }} role="img" aria-label={`${sigLinkageCounts.confirmed} chain-confirmed, ${sigLinkageCounts.armed} armed, ${sigLinkageCounts.none} standalone`}>
                    <div className="progress-bar bg-success d-flex align-items-center justify-content-center" style={{ width: `${(sigLinkageCounts.confirmed / Math.max(1, signals.length)) * 100}%`, fontSize: 11 }}>{(sigLinkageCounts.confirmed / Math.max(1, signals.length)) >= 0.05 ? sigLinkageCounts.confirmed : ""}</div>
                    <div className="progress-bar bg-warning text-dark d-flex align-items-center justify-content-center" style={{ width: `${(sigLinkageCounts.armed / Math.max(1, signals.length)) * 100}%`, fontSize: 11 }}>{(sigLinkageCounts.armed / Math.max(1, signals.length)) >= 0.05 ? sigLinkageCounts.armed : ""}</div>
                    <div className="progress-bar bg-secondary d-flex align-items-center justify-content-center" style={{ width: `${(sigLinkageCounts.none / Math.max(1, signals.length)) * 100}%`, fontSize: 11 }}>{(sigLinkageCounts.none / Math.max(1, signals.length)) >= 0.05 ? sigLinkageCounts.none : ""}</div>
                  </div>
                  <p className="text-muted small mb-2"><span className="text-success">● {sigLinkageCounts.confirmed} chain-confirmed</span> · <span className="text-warning-emphasis">● {sigLinkageCounts.armed} armed</span> · <span className="text-secondary">● {sigLinkageCounts.none} standalone</span></p>
                  <button className="btn btn-sm btn-primary" onClick={() => setView("signals")}>See sample signals →</button></div></div></div>
              </div>

              <div className="alert alert-info small mb-0">
                <strong suppressHydrationWarning>{staleSampleBanner()}.</strong> Signals/paper only, never advice.
                <details className="mt-1">
                  <summary>Learn more</summary>
                  <span>Daily bars cover only ~62 weekday bars (~3 months, Sep 30 – Dec 24, 2026; synthetic, holidays not modelled). The 2-year validation runs on bundled monthly sample bars (Dec 2024 – Dec 2026) with walk-forward on the same monthly bars. Both ranges are stated wherever they are used. A deeper daily data source is still needed for a true 2-year daily test.</span>
                </details>
              </div>
              <Disclaimer />
            </section>
          )}

          {view === "top20" && (
            <section className="pt-3">
              <h2 className="h4">Top 20 Sample Screen — US &amp; Canada, ranked from the Top 500 sample (not a buy list, never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">The head of the US + Canada ranking — NYSE, Nasdaq &amp; TSX only. Indian stocks are not in this universe; they live in <a href="https://indiainvest.vercel.app/" rel="noreferrer">IndiaInvest</a>. Composite score = momentum 30% + value 20% + quality 20% + supply/demand setup 30%. {mode === "personal" ? "★ marks your holdings, ☆ your watchlist." : "Shared mode: holdings and watchlist are hidden."} Click a column heading to sort; click a symbol to open its detail view.</p>
              <div className="row g-2 mb-3">
                <div className="col-md-6"><input className="form-control" type="search" placeholder="Search symbol, name or sector…" value={topSearch} onChange={(e) => setTopSearch(e.target.value)} aria-label="Search the Top 20" /></div>
                <div className="col-md-3">
                  <select className="form-select" value={topZone} onChange={(e) => setTopZone(e.target.value)} aria-label="Filter by zone">
                    <option value="all">All zones</option><option value="demand">Demand zone</option><option value="supply">Supply zone</option><option value="mid">Mid-range</option>
                  </select>
                </div>
                <div className="col-md-3 d-flex align-items-center"><span className="small text-muted">{topSort.sorted.length} of 20 shown</span></div>
              </div>
              {topSort.sorted.length === 0 ? (
                <div className="alert alert-secondary">No stocks match that search. Clear the search or zone filter to see the Top 20 again.</div>
              ) : (
                <div className="table-responsive">
                  {/* Column order is deliberate: Score sits right after Stock so
                      the ranking's key number is fully visible at 390px without
                      scrolling — Price was 3rd and Score was cut at the screen
                      edge (Dec 6 UI round). Same order in the Top 500 table. */}
                  <table className="table table-striped table-hover align-middle">
                    <thead><tr><SortTh label="Sample rank" k="rank" sort={topSort} /><SortTh label="Stock" k="symbol" sort={topSort} /><SortTh label="Score" k="score" sort={topSort} /><SortTh label="Price" k="price" sort={topSort} /><th>Zone</th><SortTh label="RSI" k="rsi" sort={topSort} /><SortTh label="Trend" k="trend" sort={topSort} /><th>2-yr monthly</th><th></th></tr></thead>
                    <tbody>
                      {topSort.sorted.map((s) => (
                        <tr key={s.symbol}>
                          <td>{top20.indexOf(s) + 1}</td>
                          <td><button type="button" className="btn btn-link p-0 fw-bold" onClick={() => openStock(s.symbol, "top20")} aria-label={`View ${s.symbol} details`} title={`View ${s.symbol} details`}>{s.symbol}</button> <span className="text-muted small">{s.name}</span><br /><span className="badge bg-light text-dark">{s.sector} · {s.country}</span><br /><StaleBadge compact /></td>
                          <td style={{ minWidth: 130 }}><strong>{s.score}</strong><ScoreBar v={s.score} /><span className="small text-muted">M{s.momentum} · V{s.value} · Q{s.quality} · S&amp;D{s.sdSetup}</span></td>
                          <td>${s.price.toFixed(2)}<br /><span className={s.price >= s.prevClose ? "text-success small text-nowrap" : "text-danger small text-nowrap"}>{s.price >= s.prevClose ? "▲" : "▼"} vs prev close</span></td>
                          <td><ZoneBadge zone={s.zone} /><br /><span className="small text-muted">D ${money(s.demandLow)}–${money(s.demandHigh)}</span></td>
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
              )}
              <button className="btn btn-outline-primary mt-3" onClick={() => setView("top500")}>View the full Top 500 sample ranking →</button>
              <p className="small text-muted mt-2 mb-0">The Top 20 above is the head of the ranking. The full 500-row universe — searchable and sortable — lives in Top 500 Sample Ranking.</p>
              <Disclaimer />
            </section>
          )}

          {view === "top500" && (
            <section className="pt-3">
              <h2 className="h4">Top 500 Sample Ranking — the full US + Canada sample universe (not a buy list, never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">All 500 US + Canada stocks in the frozen sample, ranked by the same composite score as the Top 20 (momentum 30% + value 20% + quality 20% + supply/demand setup 30%). No NSE/BSE names — India is covered by <a href="https://indiainvest.vercel.app/" rel="noreferrer">IndiaInvest</a>. Search finds any symbol — try AAPL. Click a column heading to sort; 50 rows per page. Click a symbol to open its detail view.</p>
              <div className="row g-2 mb-3">
                <div className="col-md-6"><input className="form-control" type="search" placeholder="Search symbol, name or sector…" value={top500Search} onChange={(e) => { setTop500Search(e.target.value); setTop500Page(0); }} aria-label="Search the Top 500" /></div>
                <div className="col-md-6 d-flex align-items-center"><span className="small text-muted">{top500Sort.sorted.length} of 500 shown · Page {top500PageSafe + 1} of {top500PageCount}</span></div>
              </div>
              {top500Sort.sorted.length === 0 ? (
                <div className="alert alert-secondary">No stocks match that search. Clear the search to see the full 500 again.</div>
              ) : (
                <>
                  {/* Same column order as Top 20: Score right after Stock, so
                      the key number is visible at 390px (Dec 6 UI round). */}
                  <div className="table-responsive">
                    <table className="table table-striped table-hover align-middle">
                      <thead><tr><SortTh label="Sample rank" k="rank" sort={top500Sort} /><SortTh label="Stock" k="symbol" sort={top500Sort} /><SortTh label="Score" k="score" sort={top500Sort} /><SortTh label="Price" k="price" sort={top500Sort} /><th>Zone</th><SortTh label="RSI" k="rsi" sort={top500Sort} /><SortTh label="Trend" k="trend" sort={top500Sort} /><th>2-yr monthly</th><th></th></tr></thead>
                      <tbody>
                        {top500PageRows.map((s) => (
                          <tr key={s.symbol}>
                            <td>{stocks.indexOf(s) + 1}</td>
                            <td><button type="button" className="btn btn-link p-0 fw-bold" onClick={() => openStock(s.symbol, "top500")} aria-label={`View ${s.symbol} details`} title={`View ${s.symbol} details`}>{s.symbol}</button> <span className="text-muted small">{s.name}</span><br /><span className="badge bg-light text-dark">{s.sector} · {s.country}</span><br /><StaleBadge compact /></td>
                            <td style={{ minWidth: 130 }}><strong>{s.score}</strong><ScoreBar v={s.score} /><span className="small text-muted">M{s.momentum} · V{s.value} · Q{s.quality} · S&amp;D{s.sdSetup}</span></td>
                            <td>${s.price.toFixed(2)}<br /><span className={s.price >= s.prevClose ? "text-success small text-nowrap" : "text-danger small text-nowrap"}>{s.price >= s.prevClose ? "▲" : "▼"} vs prev close</span></td>
                            <td><ZoneBadge zone={s.zone} /><br /><span className="small text-muted">D ${money(s.demandLow)}–${money(s.demandHigh)}</span></td>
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
                  <nav className="d-flex gap-2 align-items-center flex-wrap" aria-label="Top 500 pages">
                    <button className="btn btn-sm btn-outline-secondary" disabled={top500PageSafe === 0} onClick={() => setTop500Page(top500PageSafe - 1)}>← Prev</button>
                    <span className="small text-muted">Page {top500PageSafe + 1} of {top500PageCount} ({top500Sort.sorted.length} stocks)</span>
                    <button className="btn btn-sm btn-outline-secondary" disabled={top500PageSafe >= top500PageCount - 1} onClick={() => setTop500Page(top500PageSafe + 1)}>Next →</button>
                  </nav>
                </>
              )}
              <Disclaimer />
            </section>
          )}

          {view === "signals" && (
            <section className="pt-3">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <h2 className="h4 mb-0">Sample Signals — Dec 24 snapshot, US &amp; Canada (frozen, paper-only, never advice)</h2>
                <button className="btn btn-primary btn-sm" onClick={() => { setRecomputedAt(new Date().toLocaleString("en-CA", { timeZone: "America/Toronto" }).replace(/\.$/, "")); pushToast(`Recomputed from the bundled ${DATA_AS_OF} sample only — no fresh or live data was fetched. ${signals.length} sample setups pass the rules.`, "info"); }}>Recompute from Dec 24 sample</button>
              </div>
              <p className="text-muted">US + Canada only — NYSE, Nasdaq &amp; TSX. <span suppressHydrationWarning>{staleSampleBanner()}</span>{recomputedAt ? ` · last recomputed from that same sample ${recomputedAt}` : ""}. {RECOMPUTE_SAMPLE_NOTE} Score ≥ 45, in a BOS-confirmed demand zone, and the long supply/demand setup must still pass on recompute. Signals only, paper-only, never advice — no live orders. Click a symbol for its detail view.</p>
              <div className="row g-2 mb-3">
                <div className="col-md-6"><input className="form-control" type="search" placeholder="Search signals by symbol…" value={sigSearch} onChange={(e) => setSigSearch(e.target.value)} aria-label="Search sample signals" /></div>
                <div className="col-md-6 d-flex align-items-center"><span className="small text-muted">{filteredSignals.length} of {signals.length} signals shown</span></div>
              </div>
              {signals.length === 0 && (
                <div className="alert alert-secondary">No sample setups pass the rules in this Dec 24 snapshot. That is an honest empty state — the Recompute button re-runs the check on the same bundled Dec 24 sample — it never fetches fresh data.</div>
              )}
              {signals.length > 0 && filteredSignals.length === 0 && (
                <div className="alert alert-secondary">No signals match that search. Clear it to see all {signals.length} signals.</div>
              )}
              <div className="row g-3">
                {filteredSignals.map((s) => (
                  <div className="col-md-6" key={s.symbol}>
                    <div className="card card-lift h-100">
                      <div className="card-body">
                        {/* align-items-start: the Score badge is a flex item, and
                            the default stretch made it as tall as the symbol
                            heading (44px) even though its text is one line. */}
                        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                          <h3 className="h5 mb-1"><button type="button" className="btn btn-link p-0 fw-bold text-decoration-none" style={{ fontSize: "inherit", lineHeight: "inherit" }} onClick={() => openStock(s.symbol, "signals")} aria-label={`View ${s.symbol} details`} title={`View ${s.symbol} details`}>{s.symbol}</button> <small className="text-muted">${s.price.toFixed(2)}</small></h3>
                          <span className="badge bg-primary text-nowrap">Sample score {s.score}</span>
                        </div>
                        <p className="mb-2"><StaleBadge /></p>
                        <p className="small mb-1">Momentum {s.scoreBreakdown.momentum} · Value {s.scoreBreakdown.value} · Quality {s.scoreBreakdown.quality} · S&amp;D {s.scoreBreakdown.sdSetup}</p>
                        <p className="small mb-1">Demand zone ${money(s.demandLow)}–${money(s.demandHigh)}</p>
                        <TradeLevels entry={s.entry} stop={s.stop} target={s.target} rr={s.rr} />
                        <p className="small mb-1"><LinkageBadge linkage={s.linkage} />{s.linkage !== "none" && <span> — {s.linkageNote}</span>} <span className="text-muted">· Regime: {s.regime}</span></p>
                        <p className="small mb-1">{s.reason}</p>
                        <p className="small text-warning-emphasis mb-2"><strong>Caution:</strong> {s.caution}</p>
                        <div className="d-flex gap-2 flex-wrap">
                          {s.isNewToday && <span className="badge bg-secondary">In Dec 24 sample</span>}
                          {mode === "personal" && heldSymbols.has(s.symbol) && <span className="badge bg-warning text-dark">★ You hold this</span>}
                          {mode === "personal" && watchlist.includes(s.symbol) && <span className="badge bg-info">☆ On your watchlist</span>}
                          <button className="btn btn-sm btn-outline-success" onClick={() => openBuyModal(s.symbol, "1000")}>Paper buy $1,000</button>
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
              <h2 className="h4">Supply &amp; Demand Module — Dec 24 sample zones (never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">BOS-validated swings, zones from each stock&apos;s own daily bars. Default minimum R:R {MIN_RR_DEFAULT}. Zones are trusted only after a break of structure confirms them. This zone engine is what the Top 20 sample screen and the sample signals are built on. Scoring, zone labels and R:R levels now run on the shared @shared/investing engine (v0.1.0) — the same math IndiaInvest is built on, in one place.</p>
              <div className="row g-3">
                <div className="col-md-6">
                  <div className="card"><div className="card-body">
                    <h3 className="h6">Strategy config (JSON) — runs on the Dec 24 sample</h3><StaleBadge />
                    <textarea className="form-control font-monospace" rows={11} value={sdConfig} onChange={(e) => setSdConfig(e.target.value)} aria-label="Supply and demand config JSON" />
                    <div className="d-flex gap-2 mt-2 flex-wrap">
                      <button className="btn btn-sm btn-primary" onClick={() => {
                        try { const c = JSON.parse(sdConfig); if (typeof c.minRR !== "number") throw new Error("minRR missing"); setSdMsg(`Config loaded: ${c.name ?? "custom"} — min R:R ${c.minRR}, BOS required: ${String(c.bosRequired)}.`); pushToast("Supply & demand config validated and applied."); }
                        catch (e) { setSdMsg(`Invalid JSON: ${(e as Error).message}`); pushToast(`Invalid config JSON: ${(e as Error).message}`, "danger"); }
                      }}>Validate &amp; apply</button>
                      <button className="btn btn-sm btn-outline-secondary" onClick={() => {
                        const blob = new Blob([sdConfig], { type: "application/json" });
                        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "supply-demand-config.json"; a.click();
                        pushToast("Config exported as supply-demand-config.json.", "info");
                      }}>Export JSON</button>
                      <label className="btn btn-sm btn-outline-secondary mb-0">Import JSON
                        <input type="file" accept="application/json" hidden onChange={async (e) => {
                          const f = e.target.files?.[0]; if (!f) return;
                          setSdConfig(await f.text()); setSdMsg("Imported — press Validate & apply.");
                        }} />
                      </label>
                      <button className="btn btn-sm btn-outline-secondary" onClick={() => { setSdConfig(JSON.stringify(SD_DEFAULT_CONFIG, null, 2)); setSdMsg("Reset to default PriceAction_SupplyDemand_v1."); pushToast("Config reset to default PriceAction_SupplyDemand_v1.", "info"); }}>Reset to default</button>
                    </div>
                    {sdMsg && <p className="small mt-2 mb-0">{sdMsg}</p>}
                  </div></div>
                </div>
                <div className="col-md-6">
                  <div className="card"><div className="card-body">
                    <h3 className="h6">How a zone is built</h3><StaleBadge />
                    <ol className="small mb-0">
                      <li>Take the last ~62 daily bars (~3 months — the free quote source&apos;s limit).</li>
                      <li>The demand zone sits at the window low, the supply zone at the window high — each at most 4% wide, narrowed when the range is tight so the two zones can never overlap.</li>
                      <li>Require a break of structure (BOS): after the low, price must break the prior swing high and rally at least 2% above the demand zone.</li>
                      <li>Entry near the zone, stop just outside it, target at min R:R {MIN_RR_DEFAULT}.</li>
                      <li>Setups below the minimum R:R are shown as failing — never hidden.</li>
                    </ol>
                  </div></div>
                </div>
              </div>
              <h3 className="h6 mt-4">{sdQuery ? `Sample zones — ${sdSort.sorted.length} of 500 matching “${sdSearch.trim()}” (frozen, never advice)` : "Sample zones — Top 20 (frozen, never advice)"}</h3>
              <div className="row g-2 mb-3">
                <div className="col-md-6"><input className="form-control" type="search" placeholder="Search all 500 zones by symbol, name or sector…" value={sdSearch} onChange={(e) => setSdSearch(e.target.value)} aria-label="Search supply and demand zones" /></div>
                <div className="col-md-6 d-flex align-items-center"><span className="small text-muted">{sdQuery ? `${sdSort.sorted.length} of 500 stocks` : "Showing the Top 20 — type to search all 500. Click a symbol to open its detail view."}</span></div>
              </div>
              {sdSort.sorted.length === 0 ? (
                <div className="alert alert-secondary">No zones match that search across all 500 stocks. Clear it to see the Top 20 again.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-striped table-hover align-middle">
                    {/* Column order: Position right after Stock, so the zone
                        state reads at a glance at 390px without scrolling
                        (Dec 6 UI round). */}
                    <thead><tr><SortTh label="Stock" k="symbol" sort={sdSort} /><th>Position</th><SortTh label="Price" k="price" sort={sdSort} /><th>Demand zone</th><th>Supply zone</th><SortTh label="Setup score" k="sdSetup" sort={sdSort} /></tr></thead>
                    <tbody>
                      {sdSort.sorted.map((s) => (
                        <tr key={s.symbol}>
                          <td><button type="button" className="btn btn-link p-0 fw-bold" onClick={() => openStock(s.symbol, "supply")} aria-label={`View ${s.symbol} details`} title={`View ${s.symbol} details`}>{s.symbol}</button><br /><StaleBadge compact /></td>
                          <td><ZoneBadge zone={s.zone} /></td>
                          <td>${s.price.toFixed(2)}</td>
                          <td className="text-nowrap">${money(s.demandLow)} – ${money(s.demandHigh)}</td>
                          <td className="text-nowrap">${money(s.supplyLow)} – ${money(s.supplyHigh)}</td>
                          <td><ScoreBar v={s.sdSetup} /><span className="small">{s.sdSetup}/100</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Disclaimer />
            </section>
          )}

          {view === "stock" && detailStock && (
            <section className="pt-3">
              <button className="btn btn-sm btn-outline-secondary mb-3" onClick={backFromStock}>← Back to {detailFromLabel}</button>
              <h2 className="h4">{detailStock.symbol} — {detailStock.name} (Dec 24 sample, never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">
                <span className="badge bg-light text-dark">{detailStock.sector} · {detailStock.country}</span>{" "}
                Sample rank #{stocks.indexOf(detailStock) + 1} of 500 (Dec 24 frozen sample, not a buy list) · Score {detailStock.score} · ${detailStock.price.toFixed(2)}{" "}
                <span className={detailStock.price >= detailStock.prevClose ? "text-success small text-nowrap" : "text-danger small text-nowrap"}>{detailStock.price >= detailStock.prevClose ? "▲" : "▼"} vs prev close</span>
              </p>
              <div className="row g-3">
                <div className="col-md-6">
                  <div className="card h-100"><div className="card-body">
                    <h3 className="h6">Supply &amp; demand zones (sample)</h3><StaleBadge />
                    <p className="mb-2"><ZoneBadge zone={detailStock.zone} /> <span className="small text-muted ms-1">{detailStock.bosConfirmed ? "BOS confirmed — this zone is trusted (price broke the prior swing high and rallied ≥2% above the demand zone)." : "BOS not confirmed — the zone is shown but not trusted yet (no break of structure behind it)."}</span></p>
                    <ZoneLadder s={detailStock} />
                    <p className="small text-muted mt-3 mb-0">Zones come from the stock&apos;s own daily bars (~62 bars, Sep 30 – Dec 24, 2026): demand at the window low, supply at the window high, each at most 4% wide and narrowed when the range is tight so the two zones can never overlap. {`As of ${DATA_AS_OF}`} · sample data, not live quotes.</p>
                  </div></div>
                </div>
                <div className="col-md-6">
                  <div className="card h-100"><div className="card-body">
                    <h3 className="h6">Sample score &amp; setup</h3><StaleBadge />
                    <p className="mb-1"><strong>{detailStock.score}</strong> <span className="small text-muted">M{detailStock.momentum} · V{detailStock.value} · Q{detailStock.quality} · S&amp;D{detailStock.sdSetup}</span></p>
                    <ScoreBar v={detailStock.score} />
                    <p className="small mb-1 mt-2">RSI {detailStock.rsi} · Trend {detailStock.trend === "up" ? "▲ Up" : detailStock.trend === "down" ? "▼ Down" : "— Flat"} · Beta {detailStock.beta} · Div yield {detailStock.divYield}% · Market cap ${detailStock.marketCapB.toFixed(2)}B</p>
                    <p className="small mb-1">S&amp;D setup score {detailStock.sdSetup}/100</p>
                    <Spark symbol={detailStock.symbol} price={detailStock.price} width={260} height={72} />
                    <p className="small text-muted mb-0">2-year monthly path, Dec 2024 – Dec 2026.</p>
                  </div></div>
                </div>
              </div>
              {detailSignal && (
                <div className="card mt-3"><div className="card-body">
                  <h3 className="h6">Dec 24 sample signal — {detailSignal.symbol} (frozen, paper-only, never advice)</h3><StaleBadge />
                  <p className="small mb-1">Demand zone ${money(detailSignal.demandLow)}–${money(detailSignal.demandHigh)}</p>
                  <TradeLevels entry={detailSignal.entry} stop={detailSignal.stop} target={detailSignal.target} rr={detailSignal.rr} />
                  <p className="small mb-1"><LinkageBadge linkage={detailSignal.linkage} />{detailSignal.linkage !== "none" && <span> — {detailSignal.linkageNote}</span>} <span className="text-muted">· Regime: {detailSignal.regime}</span></p>
                  <p className="small mb-1">{detailSignal.reason}</p>
                  <p className="small text-warning-emphasis mb-0"><strong>Caution:</strong> {detailSignal.caution}</p>
                </div></div>
              )}
              <div className="d-flex gap-2 flex-wrap mt-3">
                <button className="btn btn-sm btn-outline-success" onClick={() => openBuyModal(detailStock.symbol, "1000")}>Paper buy $1,000</button>
                <button className="btn btn-sm btn-outline-secondary" onClick={() => toggleWatch(detailStock.symbol)}>{watchlist.includes(detailStock.symbol) ? "Remove from watchlist" : "Add to watchlist"}</button>
                <button className="btn btn-sm btn-outline-primary" onClick={() => setView("supply")}>Open Supply &amp; Demand →</button>
              </div>
              <Disclaimer />
            </section>
          )}

          {view === "stock" && !detailStock && (
            <section className="pt-3">
              <div className="alert alert-secondary">That stock could not be found. <button className="btn btn-link p-0" onClick={() => setView("top500")}>Open the Top 500 sample ranking →</button></div>
              <Disclaimer />
            </section>
          )}

          {view === "chain" && (
            <section className="pt-3">
              <h2 className="h4">AI ↔ Energy Linkage &amp; Power-Chain — sample chains (paper-only, never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">When an AI leader confirms, the chain arms the energy follower — the follower fires only on its own confirmation. If the leader fails, the chain cancels and says why.</p>
              <details className="small text-muted mb-3">
                <summary>Learn more — how this differs from broker conditional orders</summary>
                <span>AI leaders: NVDA, AMD, AVGO, MSFT, GOOGL, AMZN, META (ANT in the cluster). Energy followers: XOM, CVX, COP, OXY, SLB + utilities. IBKR conditional orders and Fidelity contingent orders are one hand-set threshold on one order — this is a discovered linkage with confirmation, chain backtest and robo illustration, which none of the 16 assessed platforms pre-builds. TradingView multi-condition alerts are same-symbol only. None discovers the AI→energy linkage, pre-builds the chain, requires follower confirmation, backtests the chain, or illustrates a robo allocation from it.</span>
              </details>
              <div className="row g-3">
                {displayChains.map((c) => (
                  <div className="col-md-4" key={c.id}>
                    <div className={`card card-lift h-100 border-${c.status === "confirmed" ? "success" : c.status === "cancelled" ? "danger" : "warning"}`}>
                      <div className="card-body">
                        <h3 className="h6">{c.leader} → {c.followers.join(" + ")}</h3>
                        <p className="mb-2"><StaleBadge /></p>
                        <span className={`badge bg-${c.status === "confirmed" ? "success" : c.status === "cancelled" ? "danger" : "warning"}`}>{c.status.toUpperCase()}</span>
                        {chainSimState[c.id] && <span className="badge bg-secondary ms-1">SIMULATED</span>}
                        <p className="small mt-2 mb-2">{c.reason}</p>
                        <ol className="small mb-2">
                          {c.steps.map((st, i) => (
                            <li key={i}><strong>{st.name} — {st.symbol}:</strong> {st.state} — {st.detail}</li>
                          ))}
                        </ol>
                        <div className="d-flex gap-2 flex-wrap">
                          <button className="btn btn-sm btn-outline-success" onClick={() => {
                            const live = chains.find((x) => x.id === c.id)!;
                            setChainSimState((p) => ({ ...p, [c.id]: { status: "confirmed", steps: live.steps.map((st, i) => i === 0 ? { ...st, state: "confirmed", detail: `Simulated: ${st.symbol} confirmed — BOS validated in the simulation.` } : { ...st, state: "confirmed", detail: `Simulated: ${st.symbol} fired on its own confirmation after the leader (paper). No live order.` }) } }));
                            setChainSim((p) => ({ ...p, [c.id]: "Simulated: leader confirmed → follower checked its own setup and fired (paper). No live order." }));
                            pushToast(`Chain ${c.leader} → ${c.followers.join(" + ")}: leader-confirm simulation run.`, "info");
                          }}>Simulate leader confirms</button>
                          <button className="btn btn-sm btn-outline-danger" onClick={() => {
                            const live = chains.find((x) => x.id === c.id)!;
                            setChainSimState((p) => ({ ...p, [c.id]: { status: "cancelled", steps: live.steps.map((st, i) => i === 0 ? { ...st, state: "cancelled", detail: `Simulated: ${st.symbol} failed — broke below its demand zone.` } : { ...st, state: "cancelled", detail: `Simulated: cancelled with the chain — no ${st.symbol} trigger was sent.` }) } }));
                            setChainSim((p) => ({ ...p, [c.id]: "Simulated: leader failed → chain cancelled before any follower fired. That is the protection working." }));
                            pushToast(`Chain ${c.leader} → ${c.followers.join(" + ")}: leader-fail simulation run — chain cancelled.`, "info");
                          }}>Simulate leader fails</button>
                          {chainSimState[c.id] && (
                            <button className="btn btn-sm btn-outline-secondary" onClick={() => {
                              setChainSimState((p) => { const n = { ...p }; delete n[c.id]; return n; });
                              setChainSim((p) => { const n = { ...p }; delete n[c.id]; return n; });
                              pushToast(`Chain ${c.leader} → ${c.followers.join(" + ")}: simulation reset to the sample chain state.`, "info");
                            }}>Reset simulation</button>
                          )}
                        </div>
                        {chainSim[c.id] && <p className="small mt-2 mb-0">{chainSim[c.id]}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="alert alert-secondary mt-3 small mb-0">
                <strong>Honest qualification:</strong> no assessed platform pre-builds this linkage — details in “Learn more” above.
              </div>
              <Disclaimer />
            </section>
          )}

          {view === "backtest" && (
            <section className="pt-3">
              <h2 className="h4">Backtesting, Walk-Forward, Time Machine &amp; Closed-Loop — historical sample (never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">2-year validation runs on <strong>monthly bars, Dec 2024 – Dec 2026</strong> (25 bars). Daily stress tests use the ~62 daily bars the bundled synthetic sample provides (~3 months) — that limit is stated, not hidden. A deeper daily data source is still needed for a true 2-year daily test.</p>

              <div className="card mb-3 border-success"><div className="card-body">
                <h3 className="h6">Loss-limit verification — the check that must pass</h3><StaleBadge />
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
                <div className="col-md-6 d-flex align-items-end"><p className="small text-muted mb-1">Backtest runs on monthly bars Dec 2024 – Dec 2026. Peak/valley scorecards score the strategy at its equity high and low.</p></div>
              </div>

              {(btRunning || btProgress < 100) && (
                <div className="mb-3" aria-live="polite">
                  <div className="d-flex justify-content-between small"><span>{btRunning ? `Running backtest on the bundled sample bars — ${btStrategy} on ${btSymbol}…` : "Backtest complete."}</span><span>{btProgress}%</span></div>
                  <div className="progress" role="progressbar" aria-valuenow={btProgress} aria-valuemin={0} aria-valuemax={100}>
                    <div className="progress-bar progress-bar-striped progress-bar-animated" style={{ width: `${btProgress}%` }} />
                  </div>
                </div>
              )}

              <div className="card mb-3"><div className="card-body">
                <h3 className="h6">Sample price path — {btSymbol}</h3><StaleBadge />
                <PricePath symbol={btSymbol} price={priceOf(btSymbol)} />
              </div></div>

              <h3 className="h6">2-year backtest — {btStrategy} on {BACKTEST_STOCKS.join(", ")} (monthly sample bars, paper-only)</h3>
              <p className="mb-2"><StaleBadge /></p>
              <div className="row g-3 mb-3">
                <div className="col-md-8"><VerdictBar pass={btCounts.pass} watch={btCounts.watch} fail={btCounts.fail} /></div>
                <div className="col-md-4">
                  <select className="form-select" value={btVerdict} onChange={(e) => setBtVerdict(e.target.value)} aria-label="Filter backtest rows by verdict">
                    <option value="all">All verdicts</option><option value="pass">Pass only</option><option value="watch">Watch only</option><option value="fail">Fail only</option>
                  </select>
                </div>
              </div>
              <div className="table-responsive mb-3">
                <table className="table table-striped table-hover align-middle">
                  <thead><tr><SortTh label="Stock" k="sym" sort={btSort} /><SortTh label="Total return" k="totalReturnPct" sort={btSort} /><SortTh label="Max drawdown" k="maxDrawdownPct" sort={btSort} /><SortTh label="Win rate" k="winRatePct" sort={btSort} /><th>Trades</th><SortTh label="Expectancy" k="expectancyR" sort={btSort} /><th>Peak score</th><th>Valley score</th><th style={{ minWidth: 200 }}>Verdict</th></tr></thead>
                  <tbody>
                    {btSort.sorted.map(({ sym, r }) => (
                      <tr key={sym}>
                        <td><strong>{sym}</strong><br /><StaleBadge compact /></td>
                        <td className={r.totalReturnPct >= 0 ? "text-success" : "text-danger"}>{r.totalReturnPct >= 0 ? "+" : ""}{r.totalReturnPct}%</td>
                        <td>{r.maxDrawdownPct}%</td>
                        <td>{r.winRatePct}%</td>
                        <td>{r.trades}</td>
                        <td className={r.expectancyR >= 0 ? "text-success" : "text-danger"}>{r.expectancyR}R</td>
                        <td>{r.peakScore}</td>
                        <td>{r.valleyScore}</td>
                        <td><span className={`badge bg-${r.verdict === "pass" ? "success" : r.verdict === "fail" ? "danger" : "warning"}`}>{r.verdict}</span><br /><span className="small text-muted">{r.note}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(() => {
                const wf = walkForward(btStrategy, btSymbol, priceOf(btSymbol));
                const tm = timeMachine(tmSymbol, tmDate, priceOf(tmSymbol));
                const loop = closedLoop(btSymbol, priceOf(btSymbol));
                const stress = dailyStress(btSymbol, priceOf(btSymbol));
                const btSteps: Array<{ title: string; el: React.ReactNode }> = [
                  {
                    title: `Walk-forward — ${btStrategy} on ${btSymbol}`,
                    el: (
                      <div>
                        <ExpectancyBars inR={wf.inSample.expectancyR} outR={wf.outSample.expectancyR} />
                        <p className="small mb-1">Tune year 1 (Dec 2024 – Nov 2025): expectancy <strong>{wf.inSample.expectancyR.toFixed(2)}R</strong>, return {wf.inSample.totalReturnPct}%.</p>
                        <p className="small mb-1">Test untouched year 2 (Dec 2025 – Dec 2026): expectancy <strong>{wf.outSample.expectancyR.toFixed(2)}R</strong>, return {wf.outSample.totalReturnPct}%.</p>
                        <p className="small mb-0">Decay: {wf.decayPct.toFixed(2)}R. {wf.flagReason === "negative" ? <span className="badge bg-danger">FAILS — negative expectancy in the untouched year</span> : wf.flagReason === "decay" ? <span className="badge bg-warning text-dark">DECAY FLAGGED — treat with caution</span> : <span className="badge bg-success">No material decay</span>}</p>
                        {wf.inSample.expectancyR === wf.outSample.expectancyR && (
                          <p className="small mb-0 text-muted">Both years show the same expectancy ({wf.inSample.expectancyR.toFixed(2)}R) — {wf.inSample.expectancyR === -1
                            ? `every trade in each year hit the −1R loss floor (${wf.inSample.trades} trades in year 1, ${wf.outSample.trades} in year 2), so the value is genuinely identical, not copied.`
                            : "the underlying figures coincide."} The years still differ in return ({wf.inSample.totalReturnPct}% vs {wf.outSample.totalReturnPct}%).</p>
                        )}
                      </div>
                    ),
                  },
                  {
                    title: `Daily stress test — ${btSymbol}`,
                    el: (
                      <div>
                        <StressBars symbol={btSymbol} price={priceOf(btSymbol)} />
                        <p className="small mb-1">Bars pooled: <strong>{stress.bars} daily bars</strong> ({stress.window}). Worst single day: <strong>{stress.worstDayPct}%</strong>.</p>
                        <p className="small mb-0">{stress.note}</p>
                      </div>
                    ),
                  },
                  {
                    title: "Time machine — predict from a past date",
                    el: (
                      <div>
                        <div className="row g-2 align-items-end">
                          <div className="col-md-3"><label className="form-label">Stock</label>
                            <select className="form-select" value={tmSymbol} onChange={(e) => setTmSymbol(e.target.value)}>{BACKTEST_STOCKS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
                          <div className="col-md-3"><label className="form-label">As-of date</label>
                            <input type="date" className="form-control" value={tmDate} min="2024-12-01" max="2026-12-24" onChange={(e) => setTmDate(e.target.value)} /></div>
                          <div className="col-md-6"><p className="small text-muted mb-1">No look-ahead: the prediction uses only bars up to the as-of date, then is checked against what actually happened.</p></div>
                        </div>
                        <p className="small mt-2 mb-1"><strong>Prediction at {tm.asOf} ({tmSymbol}):</strong> {tm.prediction} — predicted {tm.predictedMovePct}% over 3 months.</p>
                        <TimeMachineVisual predicted={tm.predictedMovePct} actual={tm.actual3m} />
                        <p className="small mb-1">Actual: 1 month {tm.actual1m}% · 3 months {tm.actual3m}% · 6 months {tm.actual6m}%.</p>
                        <p className="small mb-0">{tm.errorNote}</p>
                        <p className="small text-muted mb-0 mt-2">Worked example pre-loaded: NVDA as of May 1, 2026 (6 months ago) — the same calculation above.</p>
                      </div>
                    ),
                  },
                  {
                    title: `Closed-loop learning — ${btSymbol}`,
                    el: (
                      <div>
                        <LoopVisual rows={loop} />
                        <div className="table-responsive"><table className="table table-sm align-middle">
                          <thead><tr><th>Iteration</th><th>Parameters</th><th>In-sample error</th><th>Out-of-sample error</th><th>Action</th></tr></thead>
                          <tbody>
                            {loop.map((r) => (
                              <tr key={r.iteration}><td>{r.iteration}</td><td>{r.param}</td><td>{r.inSampleError}</td><td>{r.outSampleError}</td><td>{r.action}</td></tr>
                            ))}
                          </tbody>
                        </table></div>
                        <p className="small mb-0">In-sample and out-of-sample are shown separately. When out-of-sample error worsens, the change is rolled back — that is the overfitting guard.</p>
                      </div>
                    ),
                  },
                ];
                return (
                  <div className="card p-3 p-md-4 mb-3">
                    <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
                      <h3 className="h6 mb-0">{btSteps[btCarousel.idx].title} — {btCarousel.idx + 1} of {btSteps.length}</h3>
                      <StaleBadge />
                      <span className="small text-muted">Drag, swipe, or use Next →</span>
                    </div>
                    <div
                      className={`bt-carousel mt-3${btCarousel.dragging ? " carousel-dragging" : ""}`}
                      onTouchStart={btCarousel.onTouchStart}
                      onTouchEnd={btCarousel.onTouchEnd}
                      onPointerDown={btCarousel.onPointerDown}
                      onPointerMove={btCarousel.onPointerMove}
                      onPointerUp={btCarousel.onPointerUp}
                      onPointerCancel={btCarousel.onPointerCancel}
                      tabIndex={0}
                      onKeyDown={btCarousel.onKeyDown}
                      aria-roledescription="carousel"
                      aria-label={`Backtest step ${btCarousel.idx + 1} of ${btSteps.length}`}
                    >
                      {/* Keyed inner wrapper: the slide-in animation replays on
                          every step change; the focusable outer div never
                          remounts, so arrow-key navigation keeps focus. */}
                      <div key={btCarousel.idx} className={`carousel-slide ${btCarousel.dir === 1 ? "slide-next" : "slide-prev"}`}>
                        {btSteps[btCarousel.idx].el}
                      </div>
                    </div>
                    <CarouselNav label="backtest step" count={btSteps.length} c={btCarousel} />
                  </div>
                );
              })()}
              <Disclaimer />
            </section>
          )}

          {view === "paper" && (
            <section className="pt-3">
              <h2 className="h4">Paper Trading — virtual $100,000, valued at frozen sample prices</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">Fractional shares. No broker connected, no live orders. Positions, GTT triggers and journal entries are saved in this browser only.</p>
              <div className="row g-3">
                <div className="col-md-4"><div className="card card-lift"><div className="card-body">
                  <h3 className="h6">Buy (paper)</h3><StaleBadge />
                  <p className="small text-muted">Open a paper-buy ticket — pick the stock, amount and account, then confirm. Nothing is a live order.</p>
                  <p className="small mb-2">Cash available: ${moneyGrouped(cash)}</p>
                  <button className="btn btn-success w-100" onClick={() => openBuyModal("NVDA", "1000")}>Open paper-buy ticket</button>
                </div></div></div>
                <div className="col-md-4"><div className="card card-lift"><div className="card-body">
                  <h3 className="h6">GTT standing trigger (up to 1 year, OCO)</h3><StaleBadge />
                  <p className="small text-muted">Borrowed from Zerodha GTT: a standing order that fires at the trigger price, then exits at target or stop — whichever comes first.</p>
                  <button className="btn btn-primary w-100" onClick={() => { setGttErr(""); setModal("gtt"); }}>New standing trigger</button>
                  {gtts.length > 0 && (
                    <ul className="small mt-2 mb-0">
                      {gtts.map((g) => (
                        <li key={g.id}>{g.symbol}: trigger $${money(g.trigger)} → target $${money(g.target)} / stop $${money(g.stop)} · <span className="badge bg-primary">{g.status}</span> · {g.created}</li>
                      ))}
                    </ul>
                  )}
                </div></div></div>
                <div className="col-md-4"><div className="card card-lift"><div className="card-body">
                  <h3 className="h6">Basket order — buy the set, see the total first</h3><StaleBadge />
                  <p className="small text-muted">Basket: {basket.join(", ")} — $1,000 each.</p>
                  <p className="fw-bold">Total cost up front: ${(basket.reduce((a, s) => a + 1000, 0)).toLocaleString("en-CA")}</p>
                  <button className="btn btn-outline-primary w-100" onClick={() => {
                    // All-or-nothing: validate the TOTAL against cash (and
                    // every symbol) before any leg fills. Per-leg checks
                    // read the same stale `cash` closure and let a basket
                    // overspend into negative cash (2026-12-29).
                    const plan = planBasketBuy(basket, 1000, cash, priceOf);
                    if (!plan.ok) {
                      pushToast(plan.reason === "unknown-symbol"
                        ? `Basket not bought — ${plan.symbol} is not in the sample universe. Nothing was bought.`
                        : plan.reason === "empty"
                          ? "Basket is empty — add at least one symbol. Nothing was bought."
                          : `Basket not bought — $${plan.total.toLocaleString("en-CA")} total exceeds $${cash.toFixed(2)} paper cash. Nothing was bought.`, "danger");
                      return;
                    }
                    plan.legs.forEach((leg) => paperBuy(leg.symbol, leg.amount, "TFSA", true));
                    pushToast(`Basket paper-bought: ${basket.join(", ")} — $1,000 each, TFSA. No live order placed.`);
                  }}>Paper-buy basket ($1,000 each)</button>
                  <div className="mt-2">
                    <label className="form-label">Basket symbols (comma-separated)</label>
                    <input className="form-control" value={basket.join(", ")} onChange={(e) => setBasket(e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean))} />
                  </div>
                </div></div></div>
              </div>

              <h3 className="h6 mt-4">Open paper positions (sample-priced)</h3>
              {positions.length === 0 ? <p className="text-muted">No open paper positions yet — buy above, or use a paper buy from Sample Signals (Dec 24).</p> : (
                <div className="table-responsive"><table className="table table-striped table-hover align-middle">
                  <thead><tr><th>Stock</th><th>Shares</th><th>Avg cost</th><th>Price</th><th>Value</th><th>P&amp;L</th><th>Account</th><th></th></tr></thead>
                  <tbody>
                    {positions.map((p) => {
                      const v = p.shares * priceOf(p.symbol);
                      const pnl = v - p.shares * p.avgCost;
                      return (
                        <tr key={`${p.symbol}-${p.account}`}>
                          <td><strong>{p.symbol}</strong><br /><StaleBadge compact /></td><td>{p.shares.toFixed(4)}</td><td>${p.avgCost.toFixed(2)}</td>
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
                <h3 className="h6">Historical replay — practice on the past</h3><StaleBadge />
                <div className="row g-2 align-items-end">
                  <div className="col-md-3"><label className="form-label">Stock</label>
                    <select className="form-select" value={replaySymbol} onChange={(e) => { setReplaySymbol(e.target.value); setReplayIdx(0); }}>{BACKTEST_STOCKS.map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
                  <div className="col-md-6"><label className="form-label">Month {replayIdx + 1} of {replayBars.length} — {replayBar.date} · close ${replayBar.close.toFixed(2)}</label>
                    <input type="range" className="form-range" min={0} max={replayBars.length - 1} value={replayIdx} onChange={(e) => setReplayIdx(parseInt(e.target.value, 10))} />
                    <div className="progress" style={{ height: 6 }} role="progressbar" aria-valuenow={replayIdx + 1} aria-valuemin={1} aria-valuemax={replayBars.length}>
                      <div className="progress-bar" style={{ width: `${((replayIdx + 1) / replayBars.length) * 100}%` }} />
                    </div>
                  </div>
                  <div className="col-md-3"><button className="btn btn-outline-primary w-100" onClick={() => setReplayIdx((i) => Math.min(replayBars.length - 1, i + 1))}>Next month →</button></div>
                </div>
                <p className="small text-muted mb-0 mt-2">Replay walks the monthly bars Dec 2024 – Dec 2026 one month at a time, so you can practise the decision without seeing the future — the same no-look-ahead rule as the Time Machine.</p>
              </div></div>
              <Disclaimer />
            </section>
          )}

          {view === "portfolio" && (
            <section className="pt-3">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <h2 className="h4 mb-0">Portfolio — TFSA / RRSP / Non-registered / IRA (sample-priced, never advice)</h2>
                <button className="btn btn-sm btn-outline-secondary no-print" onClick={() => window.print()}>Print report</button>
              </div>
              <p className="text-muted">CAD totals at the illustrative sample FX rate {FX_CAD_PER_USD} CAD per USD {`(bundled synthetic sample as of ${DATA_AS_OF} — not a live rate)`}. Your demo holdings are shown below; paper positions from the Paper Trading tab are included at the bottom. Click a column heading to sort.</p>
              <div className="card mb-3"><div className="card-body">
                <h3 className="h6">Allocation by account</h3><StaleBadge />
                <Donut slices={pfByAccount} />
              </div></div>
              <div className="row g-2 mb-3">
                <div className="col-md-4">
                  <select className="form-select" value={pfAccount} onChange={(e) => setPfAccount(e.target.value)} aria-label="Filter portfolio by account">
                    <option value="all">All accounts</option><option>TFSA</option><option>RRSP</option><option>Non-registered</option><option>IRA</option>
                  </select>
                </div>
                <div className="col-md-8 d-flex align-items-center"><span className="small text-muted">{pfSort.sorted.length} rows shown</span></div>
              </div>
              <div className="table-responsive">
                <table className="table table-striped table-hover align-middle">
                  <thead><tr><SortTh label="Stock" k="symbol" sort={pfSort} /><SortTh label="Shares" k="shares" sort={pfSort} /><th>Avg cost (USD)</th><th>Price (USD)</th><SortTh label="Value (USD)" k="value" sort={pfSort} /><th>Value (CAD)</th><SortTh label="Account" k="account" sort={pfSort} /></tr></thead>
                  <tbody>
                    {pfSort.sorted.map((r) => (
                      <tr key={r.key}>
                        <td><strong>{r.symbol}</strong> {r.paper && <span className="badge bg-info">paper</span>}<br /><StaleBadge compact /></td>
                        <td>{r.paper ? r.shares.toFixed(4) : r.shares}</td>
                        <td>${r.avgCost.toFixed(2)}</td>
                        <td>${r.price.toFixed(2)}</td>
                        <td>${moneyGrouped(r.value)}</td>
                        <td>${moneyGrouped(r.value * FX_CAD_PER_USD)}</td>
                        <td>{r.account}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="card"><div className="card-body">
                <h3 className="h6">Console-style report</h3><StaleBadge />
                <p className="small mb-1">Holdings value (USD): ${moneyGrouped(pfConsoleTotalUsd)}{pfAccount !== "all" ? ` — ${pfAccount} only` : ""} · (CAD): ${moneyGrouped(pfConsoleTotalUsd * FX_CAD_PER_USD)}</p>
                <p className="small mb-1">Paper account value: ${moneyGrouped(accountValue)} (cash ${moneyGrouped(cash)} + positions ${moneyGrouped(portfolioValue)})</p>
                <p className="small mb-0">Tax shape (Canada): TFSA — tax-free growth; RRSP — tax-deferred; Non-registered — capital gains / dividends taxable. This is a tracker, not tax advice.</p>
              </div></div>
              <Disclaimer />
            </section>
          )}

          {view === "calendar" && (
            <section className="pt-3">
              <h2 className="h4">Earnings &amp; Events Calendar — bundled sample events</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">Includes ANT lock-up unlocks, sized as % of float — a supply event, not just a date.</p>
              <div className="card mb-3"><div className="card-body">
                <h3 className="h6">Anthropic (ANT) lock-up unlocks — the sample supply example</h3><StaleBadge />
                <p className="small text-muted mb-2">IPO $83; day-1 close $97.17. The first four tranches roughly double the float (Dec–Feb).</p>
                {(() => {
                  const antBars = antUnlockChart();
                  const antMax = Math.max(...antBars.map((b) => b.v), 1);
                  return (
                    <svg viewBox="0 0 320 92" className="w-100 mb-2" role="img" aria-label={`ANT unlock sizes by date: ${antBars.map((b) => `${b.d} ${b.label}`).join(", ")}`}>
                      {antBars.map((u, i) => (
                        <g key={u.d}>
                          <rect x={10 + i * 52} y={70 - (u.v / antMax) * 56} width={40} height={(u.v / antMax) * 56} rx={3} fill="#d97706" />
                          <text x={30 + i * 52} y={82} textAnchor="middle" fontSize="9" fill="var(--bs-secondary-color)">{u.d}</text>
                          <text x={30 + i * 52} y={66 - (u.v / antMax) * 56} textAnchor="middle" fontSize="8" fill="var(--bs-secondary-color)">{u.label}</text>
                        </g>
                      ))}
                    </svg>
                  );
                })()}
                <ul className="mb-0 small">
                  {ANT_UNLOCKS.map((u) => <li key={u.date}><strong>{u.date} — {u.shares}:</strong> {u.note}</li>)}
                </ul>
              </div></div>
              <div className="row g-2 mb-3">
                <div className="col-md-4">
                  <select className="form-select" value={calKind} onChange={(e) => setCalKind(e.target.value)} aria-label="Filter events by type">
                    <option value="all">All event types</option><option value="earnings">Earnings</option><option value="unlock">Unlock</option><option value="economic">Economic</option><option value="dividend">Dividend</option>
                  </select>
                </div>
                <div className="col-md-4">
                  <select className="form-select" value={calImpact} onChange={(e) => setCalImpact(e.target.value)} aria-label="Filter events by impact">
                    <option value="all">All impacts</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
                  </select>
                </div>
                <div className="col-md-4 d-flex align-items-center"><span className="small text-muted">{calSort.sorted.length} events shown</span></div>
              </div>
              <div className="table-responsive"><table className="table table-striped table-hover">
                <thead><tr><SortTh label="Date" k="date" sort={calSort} /><SortTh label="Event" k="title" sort={calSort} /><SortTh label="Type" k="kind" sort={calSort} /><SortTh label="Impact" k="impact" sort={calSort} /><th>Detail</th></tr></thead>
                <tbody>
                  {calSort.sorted.map((e) => (
                    <tr key={e.date + e.title}><td>{e.date}<br /><StaleBadge compact /></td><td><strong>{e.title}</strong></td><td>{e.kind}</td>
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
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <h2 className="h4 mb-0">Trade Journal — paper entries, sample prices</h2>
                <div className="d-flex gap-2">
                  <button className="btn btn-sm btn-outline-secondary no-print" onClick={() => window.print()}>Print journal</button>
                  <button className="btn btn-sm btn-primary" onClick={() => { setJSymbol(""); setJAction(""); setJReason(""); setJOutcome(""); setJLesson(""); setModal("journal"); }}>Add entry</button>
                </div>
              </div>
              <p className="text-muted">Journaled wins, losses and plan violations feed back into backtest parameters in the closed-loop learner. A journal that changes nothing is just a diary.</p>
              <div className="row g-2 mb-3">
                <div className="col-md-6"><input className="form-control" type="search" placeholder="Search journal by symbol, action or lesson…" value={jSearch} onChange={(e) => setJSearch(e.target.value)} aria-label="Search the journal" /></div>
                <div className="col-md-6 d-flex align-items-center"><span className="small text-muted">{jSort.sorted.length} of {journal.length} entries shown</span></div>
              </div>
              <div className="table-responsive"><table className="table table-striped table-hover">
                <thead><tr><SortTh label="Date" k="date" sort={jSort} /><SortTh label="Stock" k="symbol" sort={jSort} /><th>Action</th><th>Reason</th><th>Outcome</th><th>Lesson</th></tr></thead>
                <tbody>
                  {jSort.sorted.map((j) => (
                    <tr key={j.id}><td>{j.date}<br /><StaleBadge compact /></td><td><strong>{j.symbol}</strong></td><td>{j.action}</td><td className="small">{j.reason}</td><td>{j.outcome}</td><td className="small">{j.lesson}</td></tr>
                  ))}
                </tbody>
              </table></div>
              <Disclaimer />
            </section>
          )}

          {view === "robo" && (
            <section className="pt-3">
              <h2 className="h4">Robo Illustration — hypothetical sample allocation (not a recommendation, never advice)</h2>
              <p className="mb-2"><StaleBadge /></p>
              <p className="text-muted">Fidelity Go + Wealthsimple hybrid. Unlike questionnaire robos with a fixed target, this illustration shows a hypothetical allocation derived from the frozen Dec 24 sample signals — and says why in plain language. It is not a recommendation for your money and nothing is bought or sold. {mode === "personal" ? "Personal mode: illustration reflects your paper portfolio signals." : "Shared mode: illustration uses the impersonal universe only."}</p>
              <div className="table-responsive"><table className="table table-striped table-hover align-middle">
                <thead><tr><th>Sleeve</th><th>Base</th><th>Illustrated sample % (not advice)</th><th>Change vs base</th><th>Why, in plain language</th></tr></thead>
                <tbody>
                  {robo.map((r) => (
                    <tr key={r.sleeve}>
                      <td><strong>{r.sleeve}</strong><br /><StaleBadge compact /></td><td>{r.basePct}%</td><td><strong>{r.tiltPct}%</strong></td>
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
              <p className="text-muted">One lesson at a time — drag, swipe, use Next, or press →.</p>
              <div className="card p-3 p-md-4 mb-4">
                <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap">
                  <h3 className="h5 mb-0">{LEARN_LESSONS[learnCarousel.idx].title} — {learnCarousel.idx + 1} of {LEARN_LESSONS.length}</h3>
                  <span className="small text-muted">Drag, swipe, or use Next →</span>
                </div>
                <div
                  className={`learn-carousel mt-3${learnCarousel.dragging ? " carousel-dragging" : ""}`}
                  onTouchStart={learnCarousel.onTouchStart}
                  onTouchEnd={learnCarousel.onTouchEnd}
                  onPointerDown={learnCarousel.onPointerDown}
                  onPointerMove={learnCarousel.onPointerMove}
                  onPointerUp={learnCarousel.onPointerUp}
                  onPointerCancel={learnCarousel.onPointerCancel}
                  tabIndex={0}
                  onKeyDown={learnCarousel.onKeyDown}
                  aria-roledescription="carousel"
                  aria-label={`Lesson ${learnCarousel.idx + 1} of ${LEARN_LESSONS.length}`}
                >
                  {/* The keyed inner wrapper replays the slide-in animation on
                      every step change; the focusable outer div never
                      remounts, so arrow-key navigation keeps focus. */}
                  <div key={learnCarousel.idx} className={`carousel-slide ${learnCarousel.dir === 1 ? "slide-next" : "slide-prev"}`}>
                    <LessonVisual i={learnCarousel.idx} />
                    <p className="small mb-0 mt-3">{LEARN_LESSONS[learnCarousel.idx].body}</p>
                  </div>
                </div>
                <CarouselNav label="lesson" count={LEARN_LESSONS.length} c={learnCarousel} />
              </div>
              <h3 className="h5">Broker-fit guide — by profile (no broker connected, paper-only)</h3>
              <p className="text-muted small">No broker is connected. Products stay broker-free and paper-only until you pick one.</p>
              <div className="table-responsive"><table className="table table-striped table-hover">
                <thead><tr><th>Broker</th><th>Best for</th><th>What InvestEasy borrows</th></tr></thead>
                <tbody>
                  {BROKER_GUIDE.map((b) => (
                    <tr key={b.broker}><td><strong>{b.broker}</strong></td><td>{b.bestFor}</td><td className="small">{b.note}</td></tr>
                  ))}
                </tbody>
              </table></div>
              <div className="card"><div className="card-body">
                <h3 className="h6">No-code rule builder — runs on the Dec 24 sample</h3><StaleBadge />
                <p className="small text-muted">Build a rule in words; it becomes a JSON config the supply &amp; demand module can run. Example: “Paper-buy when price enters a demand zone after a break of structure, with R:R at least 2.5 and RSI below 70.” Rules run on the bundled Dec 24 sample only — never fresh data, never advice.</p>
                <button className="btn btn-primary" onClick={() => setModal("rule")}>Open rule builder</button>
                {sdMsg && <p className="small mt-2 mb-0">{sdMsg}</p>}
              </div></div>
              <Disclaimer />
            </section>
          )}

          <footer className="mt-4 pt-3 border-top small text-muted">
            <p className="mb-1">InvestEasy v1.0 Beta — free now; freemium later (no billing in this build). Top 500 US+Canada · Supply &amp; demand · Power-Chain · Backtest · Paper trading ($100k virtual) · TFSA/RRSP.</p>
            <p className="mb-1" suppressHydrationWarning>{staleSampleBanner()}.</p>
            <p className="mb-0">Signals only — never advice. Paper trading only; no live orders, ever.</p>
          </footer>
        </main>
      </div>

      <Toasts toasts={toasts} />

      {/* Genie floating helper — the only addition to this page. */}
      <Genie ctx={genieCtx} />

      <Modal open={modal === "buy"} title="Paper buy ticket" onClose={() => setModal(null)} footer={
        <>
          <button className="btn btn-outline-secondary" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-success" onClick={() => {
            const amt = parseFloat(buyAmount) || 0;
            if (amt <= 0) { setBuyErr("Enter an amount greater than $0."); return; }
            if (amt > cash) { setBuyErr(`Not enough paper cash — $${amt.toFixed(2)} requested, $${cash.toFixed(2)} available.`); return; }
            if (paperBuy(buySymbol, amt, buyAccount)) { setBuyErr(""); setModal(null); }
          }}>Confirm paper buy</button>
        </>
      }>
        <p className="small text-muted">Paper only — no broker is connected and no live order is ever placed. Prices are the frozen sample below.</p>
        <p className="mb-2"><StaleBadge /></p>
        <label className="form-label">Stock</label>
        <select className="form-select mb-2" value={buySymbol} onChange={(e) => setBuySymbol(e.target.value)}>
          {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} — ${s.price.toFixed(2)}</option>)}
        </select>
        <label className="form-label">Amount (USD)</label>
        <input className={`form-control mb-2 ${buyErr ? "is-invalid" : ""}`} value={buyAmount} onChange={(e) => { setBuyAmount(e.target.value); setBuyErr(""); }} inputMode="decimal" aria-label="Paper-buy amount in USD" />
        <label className="form-label">Account</label>
        <select className="form-select mb-2" value={buyAccount} onChange={(e) => setBuyAccount(e.target.value as Position["account"])}><option>TFSA</option><option>RRSP</option><option>Non-registered</option><option>IRA</option></select>
        <p className="small text-muted mb-0">Cash available: ${cash.toFixed(2)} · Price: ${priceOf(buySymbol).toFixed(2)} · Shares: {((parseFloat(buyAmount) || 0) / (priceOf(buySymbol) || 1)).toFixed(4)}</p>
        {buyErr && <div className="invalid-feedback d-block">{buyErr}</div>}
      </Modal>

      <Modal open={modal === "gtt"} title="New GTT standing trigger" onClose={() => setModal(null)} footer={
        <>
          <button className="btn btn-outline-secondary" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={addGtt}>Set standing trigger</button>
        </>
      }>
        <p className="small text-muted">A standing paper trigger (up to 1 year, OCO) checked against frozen sample prices only: fires at the trigger price, then exits at target or stop — whichever comes first. Paper only, never a live order.</p>
        <p className="mb-2"><StaleBadge /></p>
        <label className="form-label">Stock</label>
        <select className="form-select mb-2" value={gttSymbol} onChange={(e) => setGttSymbol(e.target.value)}>
          {stocks.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol} — ${s.price.toFixed(2)}</option>)}
        </select>
        <div className="row g-2">
          <div className="col-4"><label className="form-label">Trigger $</label><input className="form-control" value={gttTrigger} onChange={(e) => { setGttTrigger(e.target.value); setGttErr(""); }} inputMode="decimal" /></div>
          <div className="col-4"><label className="form-label">Target $</label><input className="form-control" value={gttTarget} onChange={(e) => { setGttTarget(e.target.value); setGttErr(""); }} inputMode="decimal" /></div>
          <div className="col-4"><label className="form-label">Stop $</label><input className="form-control" value={gttStop} onChange={(e) => { setGttStop(e.target.value); setGttErr(""); }} inputMode="decimal" /></div>
        </div>
        {gttErr && <div className="invalid-feedback d-block mt-2">{gttErr}</div>}
      </Modal>

      <Modal open={modal === "rule"} title="No-code rule builder" onClose={() => setModal(null)} footer={
        <>
          <button className="btn btn-outline-secondary" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={() => {
            const msg = `Rule saved: ${rbWhen} ${rbAnd}, ${rbThen}. It runs against the bundled Dec 24, 2026 sample in the Sample Signals tab — no fresh data is fetched.`;
            setSdMsg(msg);
            pushToast("Rule saved.");
            setModal(null);
          }}>Save rule</button>
        </>
      }>
        <p className="small text-muted">Build a rule in words; it becomes a JSON config the supply &amp; demand module can run on the bundled Dec 24 sample only — never fresh data, never advice.</p>
        <p className="mb-2"><StaleBadge /></p>
        <label className="form-label">When</label>
        <select className="form-select mb-2" value={rbWhen} onChange={(e) => setRbWhen(e.target.value)}>
          <option>Price enters a demand zone</option><option>Price breaks above a swing high (BOS)</option><option>RSI drops below 30</option><option>AI leader confirms, then follower confirms</option>
        </select>
        <label className="form-label">And</label>
        <select className="form-select mb-2" value={rbAnd} onChange={(e) => setRbAnd(e.target.value)}>
          <option>and R:R ≥ 2.5</option><option>and RSI &lt; 70</option><option>and regime is risk-on</option><option>and no ANT unlock within 14 days</option>
        </select>
        <label className="form-label">Then</label>
        <select className="form-select" value={rbThen} onChange={(e) => setRbThen(e.target.value)}>
          <option>then paper-buy $1,000</option><option>then arm a GTT trigger</option><option>then alert only</option>
        </select>
      </Modal>

      <Modal open={modal === "journal"} title="Add a journal entry" onClose={() => setModal(null)} footer={
        <>
          <button className="btn btn-outline-secondary" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={() => {
            const symbol = jSymbol.trim().toUpperCase();
            if (!symbol) { pushToast("Enter a symbol for the journal entry.", "danger"); return; }
            setJournal((prev) => [...prev, { id: `j-${Date.now()}`, date: new Date().toISOString().slice(0, 10), symbol, action: jAction.trim() || "—", reason: jReason.trim() || "—", outcome: jOutcome.trim() || "Open", lesson: jLesson.trim() || "—" }]);
            pushToast(`Journal entry added for ${symbol}.`);
            setModal(null);
          }}>Add entry</button>
        </>
      }>
        <div className="row g-2">
          <div className="col-md-6"><label className="form-label">Symbol</label><input className="form-control" value={jSymbol} onChange={(e) => setJSymbol(e.target.value)} placeholder="NVDA" /></div>
          <div className="col-md-6"><label className="form-label">Outcome</label><input className="form-control" value={jOutcome} onChange={(e) => setJOutcome(e.target.value)} placeholder="Open" /></div>
          <div className="col-12"><label className="form-label">Action</label><input className="form-control" value={jAction} onChange={(e) => setJAction(e.target.value)} placeholder="Paper buy — demand zone" /></div>
          <div className="col-12"><label className="form-label">Reason</label><input className="form-control" value={jReason} onChange={(e) => setJReason(e.target.value)} placeholder="Why you took the trade" /></div>
          <div className="col-12"><label className="form-label">Lesson</label><input className="form-control" value={jLesson} onChange={(e) => setJLesson(e.target.value)} placeholder="What it taught you" /></div>
        </div>
      </Modal>
    </div>
  );
}

