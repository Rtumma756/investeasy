// Round 10 (2026-12-29): basket paper-buy must be all-or-nothing against
// the TOTAL cost. Bug: the basket handler looped paperBuy() per leg, and
// each leg checked `usdAmount > cash` against the same stale React-state
// `cash` closure (state updates queue, the variable does not change during
// the loop). With $1,500 cash and the default 3 x $1,000 basket, every leg
// passed its $1,000 <= $1,500 check and cash ended at -$1,500. An unknown
// symbol mid-basket also left earlier legs filled while the toast claimed
// the basket "stopped".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { planBasketBuy } = await import("../lib/paper-basket.ts");
const priceOf = (s) => ({ NVDA: 180, XOM: 150, NEE: 79 })[s] ?? 0;

test("basket total exceeding cash is rejected whole (no negative cash)", () => {
  const plan = planBasketBuy(["NVDA", "XOM", "NEE"], 1000, 1500, priceOf);
  assert.equal(plan.ok, false);
  assert.equal(plan.reason, "insufficient-cash");
  assert.equal(plan.total, 3000);
});

test("basket exactly affordable is accepted with every leg priced", () => {
  const plan = planBasketBuy(["NVDA", "XOM", "NEE"], 1000, 3000, priceOf);
  assert.equal(plan.ok, true);
  assert.equal(plan.total, 3000);
  assert.deepEqual(plan.legs.map((l) => l.symbol), ["NVDA", "XOM", "NEE"]);
  assert.ok(plan.legs.every((l) => l.shares > 0));
});

test("unknown symbol rejects the whole basket before any leg fills", () => {
  const plan = planBasketBuy(["NVDA", "NOPE", "NEE"], 1000, 100000, priceOf);
  assert.equal(plan.ok, false);
  assert.equal(plan.reason, "unknown-symbol");
  assert.equal(plan.symbol, "NOPE");
});

test("empty basket and non-positive amount are rejected", () => {
  assert.equal(planBasketBuy([], 1000, 100000, priceOf).ok, false);
  assert.equal(planBasketBuy(["NVDA"], 0, 100000, priceOf).ok, false);
  assert.equal(planBasketBuy(["NVDA"], Number.NaN, 100000, priceOf).ok, false);
});

test("component validates the basket plan before buying any leg", () => {
  const app = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
  assert.match(app, /planBasketBuy\(basket, 1000, cash, priceOf\)/);
  // The old unchecked per-leg loop (stale-cash check) must be gone.
  assert.doesNotMatch(app, /basket\.forEach\(\(s\) => \{ if \(!paperBuy/);
});
