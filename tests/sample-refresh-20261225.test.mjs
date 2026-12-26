// Dec 25, 2026 stale-sample refresh: the bundled sample was regenerated
// (new seed) for Dec 24, 2026 — the last trading day before the Dec 25
// holiday — and is labelled synthetic/frozen, never real or live quotes.
// Paper-only, never advice. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./alias-loader.mjs", import.meta.url);
const { buildStocks, dailyBars, monthlyBars, CALENDAR_EVENTS, ANT_UNLOCKS, DATA_AS_OF, SAMPLE_SEED } =
  await import("../lib/data.ts");
const { todaysSignals, computeRegime, powerChains } = await import("../lib/engine.ts");
const { SAMPLE_DATE_ISO, staleSampleBadge, staleSampleBanner } = await import("../lib/sample-age.ts");

test("sample is honestly dated Dec 24, 2026 and ages into stale", () => {
  assert.equal(SAMPLE_DATE_ISO, "2026-12-24");
  assert.equal(DATA_AS_OF, "Dec 24, 2026");
  assert.equal(SAMPLE_SEED, "2026-12-24");
  assert.equal(staleSampleBadge(new Date(2026, 11, 25)), "Frozen sample · Dec 24, 2026 · 1 day old");
  assert.match(staleSampleBadge(new Date(2027, 0, 15)), /^Stale sample · Dec 24, 2026 · 22 days old$/);
  assert.match(staleSampleBanner(new Date(2026, 11, 25)), /synthetic.*not live quotes/);
});

test("figures were regenerated, not relabelled (seed jitter moves anchors)", () => {
  const stocks = buildStocks();
  assert.equal(stocks.length, 500);
  const aapl = stocks.find((s) => s.symbol === "AAPL");
  assert.notEqual(aapl.price, 262.3, "AAPL must not keep the old Nov anchor price");
  assert.ok(aapl.price > 262.3 * 0.92 && aapl.price < 262.3 * 1.08, "within ±8% jitter band");
  // Deterministic: rebuilding gives identical figures.
  assert.deepEqual(buildStocks().slice(0, 5), stocks.slice(0, 5));
  const signals = todaysSignals(stocks, computeRegime(stocks).label);
  assert.ok(signals.length > 0, "signals non-empty on refreshed sample");
  for (const s of signals) assert.ok(s.stop < s.entry && s.entry < s.target && s.rr === 2.5);
});

test("bar windows end at the sample date", () => {
  const daily = dailyBars("NVDA", 100);
  assert.equal(daily.length, 62);
  assert.equal(daily[0].date, "2026-09-30");
  assert.equal(daily[daily.length - 1].date, "2026-12-24");
  for (const b of daily) {
    const dow = new Date(`${b.date}T00:00:00Z`).getUTCDay();
    assert.ok(dow !== 0 && dow !== 6, `${b.date} is a weekday`);
  }
  const monthly = monthlyBars("NVDA", 100);
  assert.equal(monthly.length, 25);
  assert.equal(monthly[0].date, "2024-12-01");
  assert.equal(monthly[monthly.length - 1].date, "2026-12-01");
});

test("calendar holds only events ahead of the sample; Dec 15 unlock elapsed", () => {
  for (const e of CALENDAR_EVENTS) assert.ok(!/Dec \d+, 2026/.test(e.date), `${e.date} is not elapsed`);
  assert.match(ANT_UNLOCKS[0].note, /Elapsed before this Dec 24 sample/);
  assert.match(ANT_UNLOCKS[3].note, /Feb 2, 2027/, "4th-tranche conflict stays flagged");
});

test("no old sample date or live/advice claim survives in app source", () => {
  for (const f of ["../app/page.tsx", "../app/layout.tsx", "../components/InvestEasyApp.tsx", "../lib/data.ts", "../lib/engine.ts", "../lib/genie.ts", "../lib/genie-live.ts"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.ok(!src.includes("Nov 25"), `${f} must not carry the old sample date`);
    assert.ok(!src.includes("live FX"), `${f} must not claim live FX`);
  }
  const page = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
  assert.match(page, /never advice/);
  assert.match(page, /Paper-only|paper-only/);
  const chains = powerChains(buildStocks());
  for (const c of chains) assert.match(c.reason, /Demo scenario|demo scenario/);
});
