// Dec 22, 2026 re-UAT fix round: per-card stale badge, computed age,
// section-heading scrub, recompute wording, spacing guards.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  RECOMPUTE_SAMPLE_NOTE,
  sampleAgeDays,
  sampleAgeLabel,
  staleSampleBadge,
  staleSampleBanner,
} from "../lib/sample-age.ts";

// Reconcile Dec 22: app = components/InvestEasyApp.tsx (/app), landing =
// app/page.tsx (/), badge = shared components/StaleBadge.tsx.
const page = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const badge = readFileSync(new URL("../components/StaleBadge.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const genie = readFileSync(new URL("../lib/genie.ts", import.meta.url), "utf8");
const genieLive = readFileSync(new URL("../lib/genie-live.ts", import.meta.url), "utf8");
const engine = readFileSync(new URL("../lib/engine.ts", import.meta.url), "utf8");

test("sample age is computed from Dec 24, 2026 (1 day on Dec 25, stale after a week)", () => {
  assert.equal(sampleAgeDays(new Date(2026, 11, 25)), 1);
  assert.equal(sampleAgeLabel(new Date(2026, 11, 25)), "1 day old");
  assert.equal(sampleAgeDays(new Date(2026, 11, 24)), 0);
  assert.equal(sampleAgeDays(new Date(2027, 0, 25)), 32);
  assert.equal(
    staleSampleBadge(new Date(2026, 11, 25)),
    "Frozen sample · Dec 24, 2026 · 1 day old",
  );
  assert.equal(
    staleSampleBadge(new Date(2027, 0, 15)),
    "Stale sample · Dec 24, 2026 · 22 days old",
  );
  assert.match(staleSampleBanner(new Date(2026, 11, 25)), /1 day old.*synthetic.*frozen.*not live quotes/);
  // Age must not be hardcoded in the UI source.
  assert.ok(!page.includes("1 day old"), "page must compute age, not hardcode it");
  assert.ok(!landing.includes("1 day old"), "landing must compute age, not hardcode it");
  assert.match(badge, /staleSampleBadge\(\)/);
  assert.match(page, /staleSampleBanner\(\)/);
  assert.match(landing, /staleSampleBanner\(\)/);
});

test("every figure card/row carries its own stale badge", () => {
  const uses = page.split("<StaleBadge").length - 1;
  assert.ok(uses >= 35, `expected >=35 StaleBadge uses, got ${uses}`);
  assert.ok(landing.includes("<StaleBadge"), "landing carries a stale badge");
  // Signal, chain, robo, stock-row, backtest-row, portfolio-row badges.
  assert.match(page, /Sample score \{s\.score\}/);
  for (const marker of [
    "Market regime (sample)",
    "Paper account (sample-priced)",
    "Sample zones — Top 20",
    "Illustrated sample % (not advice)",
    "Open paper positions (sample-priced)",
  ]) assert.ok(page.includes(marker), `missing ${marker}`);
  // Compact row badges in tables (stock/signal/strategy/robo rows).
  const compact = page.split("<StaleBadge compact").length - 1;
  assert.ok(compact >= 8, `expected >=8 compact row badges, got ${compact}`);
});

test("section headings/nav scrubbed to frozen-sample, never-advice wording", () => {
  for (const banned of [
    "Top 20 Buy", "Today's Buy Signals", "New today", "Recompute now",
    "live supply example", "Live chain state", "Sample tilt</th>",
    "Top 500 Ranking —", "Robo Illustration — sample-data tilt",
  ]) assert.ok(!page.includes(banned), `page must not contain ${banned}`);
  for (const banned of ["Top 20 Buy", "buy signals today", "Today's signals", "live FX", "real monthly bars"]) {
    assert.ok(!landing.includes(banned), `landing must not contain ${banned}`);
  }
  for (const required of [
    "Top 20 Sample Screen", "Top 500 Sample Ranking", "Sample Signals (Dec 24)",
    "Robo Illustration (Not Advice)", "never advice", "Paper-only", "Beta",
  ]) assert.ok(page.includes(required), `page missing ${required}`);
  for (const banned of ["Top signals:", "Robo tilt:", "Upcoming items on the app's calendar", "robo mode. What"]) {
    assert.ok(!genie.includes(banned), `genie must not contain ${banned}`);
  }
  assert.match(genie, /Highest-scored sample setups \(frozen, never advice\)/);
  assert.match(genie, /staleSampleBadge\(\)/);
  assert.match(genie, /recomputeFetchesFreshData: false/);
  assert.ok(!genieLive.includes("top signals"), "tool description scrubbed");
  assert.ok(!genieLive.includes("NSE symbols"), "tool symbols are US/CA sample");
  assert.ok(!engine.includes("tilting up"), "robo reasons are illustration wording");
  assert.match(engine, /hypothetical, not advice/);
});

test("recompute wording never implies fresh/live fetch", () => {
  assert.match(RECOMPUTE_SAMPLE_NOTE, /bundled Dec 24, 2026 sample only/);
  assert.match(RECOMPUTE_SAMPLE_NOTE, /never fetches fresh or live data/);
  assert.match(page, /Recompute from Dec 24 sample/);
  assert.match(page, /no fresh or live data was fetched/);
  assert.match(page, /RECOMPUTE_SAMPLE_NOTE/);
});

test("badge spacing: wraps, no clip, overflow + 44px guards intact", () => {
  assert.match(css, /\.stale-badge \{[^}]*white-space: normal/);
  assert.match(css, /\.stale-badge \{[^}]*overflow-wrap: anywhere/);
  assert.match(css, /\.stale-badge \{[^}]*max-width: 100%/);
  assert.match(css, /overflow-x: clip/);
  assert.match(css, /min-height: 44px/);
});
