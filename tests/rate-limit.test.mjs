// Rate-limit (2026-12-26): per-IP + global caps, honest 429 shape inputs,
// blocked attempts do not extend lockout; routes wired before quota spend.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { RouteRateLimiter, clientKey, rateLimitHeaders } from "../lib/rate-limit.ts";
const lim = new RouteRateLimiter([{ limit: 2, windowMs: 60000 }], [{ limit: 3, windowMs: 3600000 }]);
assert.equal(lim.attempt("a", 1000).allowed, true);
assert.equal(lim.attempt("a", 2000).allowed, true);
const blocked = lim.attempt("a", 3000);
assert.equal(blocked.allowed, false); assert.equal(blocked.scope, "ip");
assert.ok(blocked.retryAfterSeconds >= 1);
assert.equal(rateLimitHeaders(blocked)["Retry-After"], String(blocked.retryAfterSeconds));
assert.equal(lim.attempt("b", 3000).allowed, true); // other caller unaffected until global
assert.equal(lim.attempt("c", 3000).allowed, false); // global backstop
const req = new Request("http://x/api", { headers: { "x-real-ip": "203.0.113.9" } });
assert.ok(!clientKey(req).includes("203")); // hashed, raw IP never stored
for (const f of ['genie-live-token', 'genie-tts']) {
  const src = readFileSync(new URL(`../app/api/${f}/route.ts`, import.meta.url), "utf8");
  assert.match(src, /RateLimiter\.attempt\(clientKey\(req\)\)/, f);
  assert.match(src, /too_many_requests/, f);
  assert.ok(src.indexOf("too_many_requests") < src.indexOf("GEMINI_API_KEY;"), f+" limit before key use");
}
console.log("rate-limit OK");
