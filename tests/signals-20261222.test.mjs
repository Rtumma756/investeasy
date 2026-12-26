// Dec 22, 2026 UAT fix regression: sample signals must not be 0/0, zone
// geometry must be coherent, and advice/today labels must stay removed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

// lib/data.ts imports "@shared/investing" (tsconfig alias); register the
// test loader so plain node can import the real engine (reconcile Dec 22).
register("./alias-loader.mjs", import.meta.url);
const { buildStocks } = await import("../lib/data.ts");
const { todaysSignals, computeRegime } = await import("../lib/engine.ts");

const stocks = buildStocks();

test("zone distribution includes demand, mid and supply (not all mid)", () => {
  // Reconcile Dec 22: main's deriveZones (zones from each stock's own
  // daily bars + BOS gate, Dec 4-5) supersedes the audit branch's inline
  // zone geometry (162/207/131, 40 setups) — both fix the same 0/0 bug,
  // and main's is the QUALITY-BAR-guarded one. Exact counts guard drift.
  const counts = { demand: 0, mid: 0, supply: 0 };
  for (const s of stocks) counts[s.zone]++;
  assert.deepEqual(counts, { demand: 170, mid: 74, supply: 256 }); // Dec 24, 2026 regenerated sample
});

test("zone bands are ordered and price sits in the named band", () => {
  for (const s of stocks) {
    assert.ok(s.demandLow < s.demandHigh, `${s.symbol} demand band`);
    assert.ok(s.demandHigh < s.supplyLow, `${s.symbol} demand<supply`);
    assert.ok(s.supplyLow < s.supplyHigh, `${s.symbol} supply band`);
    if (s.zone === "demand") assert.ok(s.price >= s.demandLow && s.price <= s.demandHigh, `${s.symbol} in demand`);
    if (s.zone === "supply") assert.ok(s.price >= s.supplyLow && s.price <= s.supplyHigh, `${s.symbol} in supply`);
    if (s.zone === "mid") assert.ok(s.price > s.demandHigh && s.price < s.supplyLow, `${s.symbol} mid`);
  }
});

test("sample-signal eligibility is non-zero with stop < entry < target", () => {
  // Real engine: score>=45, demand zone, trend not down, BOS-confirmed,
  // cap 40. Dec 24, 2026 regenerated synthetic sample yields 9 setups.
  const signals = todaysSignals(stocks, computeRegime(stocks).label);
  assert.equal(signals.length, 9, "sample signals must be 9 (not 0/0)");
  for (const s of signals) {
    assert.ok(s.stop < s.entry && s.entry < s.target, `${s.symbol} stop<entry<target`);
    assert.equal(s.rr, 2.5, `${s.symbol} R:R 2.5`);
  }
  const engine = readFileSync(new URL("../lib/engine.ts", import.meta.url), "utf8");
  assert.match(engine, /s\.score >= 45 && s\.zone === "demand" && s\.trend !== "down" && s\.bosConfirmed/);
});

test("advice/today labels removed; frozen sample wording present", () => {
  // Reconcile Dec 22: app lives in components/InvestEasyApp.tsx (/app),
  // landing in app/page.tsx (/). Both must carry the scrubbed labels.
  const page = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
  const landing = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const genie = readFileSync(new URL("../lib/genie.ts", import.meta.url), "utf8");
  for (const banned of ["Top 20 Buy", "Today's Buy Signals", "Today&apos;s Buy Signals", "New today", "buy signals from", "Tilt now"]) {
    assert.ok(!page.includes(banned), `page must not contain ${banned}`);
  }
  assert.ok(!genie.includes("Today's Buy Signals"), "genie must not contain Today's Buy Signals");
  assert.match(page, /Sample Signals \(Dec 24\)/);
  assert.match(page, /Top 20 Sample Screen/);
  assert.match(page, /Robo Illustration/);
  assert.match(page, /never advice/);
  for (const banned of ["Top 20 Buy", "Today's Buy Signals", "buy signals today", "live FX"]) {
    assert.ok(!landing.includes(banned), `landing must not contain ${banned}`);
  }
  assert.match(landing, /Top 20 Sample Screen/);
  assert.match(landing, /Beta/);
  assert.match(landing, /never advice/);
  assert.match(landing, /<StaleBadge/);
});
