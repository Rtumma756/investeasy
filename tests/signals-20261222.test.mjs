// Dec 22, 2026 UAT fix regression: sample signals must not be 0/0, zone
// geometry must be coherent, and advice/today labels must stay removed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildStocks } from "../lib/data.ts";

const stocks = buildStocks();

test("zone distribution includes demand, mid and supply (not all mid)", () => {
  const counts = { demand: 0, mid: 0, supply: 0 };
  for (const s of stocks) counts[s.zone]++;
  assert.ok(counts.demand > 50, `demand count ${counts.demand}`);
  assert.ok(counts.mid > 50, `mid count ${counts.mid}`);
  assert.ok(counts.supply > 50, `supply count ${counts.supply}`);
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
  // Mirrors todaysSignals() filter in lib/engine.ts (score>=45, demand zone,
  // trend not down, cap 40); engine import is extensionless for Next bundler.
  const eligible = stocks.filter((s) => s.score >= 45 && s.zone === "demand" && s.trend !== "down").slice(0, 40);
  assert.ok(eligible.length > 0, "signals must not be 0/0");
  for (const s of eligible) {
    const entry = s.price;
    const stop = Math.round(s.demandLow * 0.985 * 100) / 100;
    const target = Math.round((entry + (entry - stop) * 2.5) * 100) / 100;
    assert.ok(stop < entry && entry < target, `${s.symbol} stop<entry<target`);
  }
  const engine = readFileSync(new URL("../lib/engine.ts", import.meta.url), "utf8");
  assert.match(engine, /s\.score >= 45 && s\.zone === "demand" && s\.trend !== "down"/);
});

test("advice/today labels removed; stale sample wording present", () => {
  const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const genie = readFileSync(new URL("../lib/genie.ts", import.meta.url), "utf8");
  for (const banned of ["Top 20 Buy", "Today's Buy Signals", "Today&apos;s Buy Signals", "New today", "buy signals from", "Tilt now"]) {
    assert.ok(!page.includes(banned), `page must not contain ${banned}`);
  }
  assert.ok(!genie.includes("Today's Buy Signals"), "genie must not contain Today's Buy Signals");
  assert.match(page, /Sample Signals \(Nov 25\)/);
  assert.match(page, /Top 20 Sample Screen/);
  assert.match(page, /Robo Illustration/);
  assert.match(page, /never advice/);
});
