import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HASH_VIEWS, hashForView, parseHash } from "../lib/hash-route.ts";
const app = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
test("every view round-trips through its hash", () => {
  for (const v of HASH_VIEWS) assert.deepEqual(parseHash(hashForView(v)), { view: v, valid: true });
  assert.deepEqual(parseHash("#stock/nvda"), { view: "stock", symbol: "NVDA", valid: true });
  assert.equal(hashForView("stock", "brk-b"), "#stock/BRK-B");
});
test("invalid hash falls back home, empty is home", () => {
  assert.deepEqual(parseHash("#nope"), { view: "home", valid: false });
  assert.deepEqual(parseHash(""), { view: "home", valid: true });
  assert.deepEqual(parseHash("#stock/%"), { view: "home", valid: false });
});
test("app wires hashchange + pushState, ranking labels stale-qualified", () => {
  assert.match(app, /addEventListener\("hashchange"/);
  assert.match(app, /history\.pushState/);
  assert.match(app, /Top 500 Sample Ranking \(Nov 25\)/);
  assert.match(app, /Sample rank/);
  assert.doesNotMatch(app, /Top 20 Buy|Today's Buy Signals|New today/);
});
