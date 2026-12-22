import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HASH_VIEWS, hashForView, parseHash } from "../lib/hash-route.ts";
const app = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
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
test("landing view-specific CTAs deep-link to their app view (re-UAT Dec 22)", () => {
  // Hero ranking card + closing CTA name the signals view; the 3 step
  // cards name Top 20 / Sample Signals / Paper. None may land on Home.
  assert.match(landing, /<Link href="\/app#signals"[^>]*>See all sample signals \(Nov 25\)/);
  assert.match(landing, /<Link href="\/app#top20"[^>]*>Top 20 Sample Screen/);
  assert.match(landing, /<Link href="\/app#signals"[^>]*>Sample Signals \(Nov 25\)/);
  assert.match(landing, /<Link href="\/app#paper"[^>]*>Paper trading/);
  assert.match(landing, /<Link href="\/app#signals"[^>]*>See sample signals \(Nov 25\)/);
  // No view-specific label may point at plain /app (Home).
  assert.doesNotMatch(landing, /<Link href="\/app"[^>]*>(See all sample signals|Top 20 Sample Screen|Sample Signals|Paper trading|See sample signals)/);
  // Every landing hash target is a real hash view the app restores.
  const hashes = [...landing.matchAll(/href="\/app#([a-z0-9]+)"/g)].map((m) => m[1]);
  assert.ok(hashes.length >= 5, `expected >=5 landing deep links, got ${hashes.length}`);
  for (const h of hashes) assert.ok(HASH_VIEWS.includes(h), `landing hash #${h} must be a known view`);
  // Generic CTAs stay plain /app (Home is the intended landing there).
  assert.match(landing, /<Link href="\/app"[^>]*>Open app/);
  assert.match(landing, /<Link href="\/app"[^>]*>Launch app/);
});
test("landing ranking card: leaders are not necessarily signal setups", () => {
  // CSCO/CMG/UDR lead the ranking but are not among the 19 signal setups
  // (top signals CVNA/KEY/PNW); the card must not imply they are setups.
  assert.match(landing, /ranking leaders — not necessarily signal setups/i);
  assert.match(landing, /Top of the sample ranking/);
  // Stale/Beta/paper/not-advice labels stay on the landing.
  assert.match(landing, /Beta/);
  assert.match(landing, /Nov 25/);
  assert.match(landing, /<StaleBadge/);
  assert.match(landing, /never advice/);
  assert.match(landing, /[Pp]aper-only/);
  assert.doesNotMatch(landing, /27 days old/, "age must be computed, not hardcoded");
});
