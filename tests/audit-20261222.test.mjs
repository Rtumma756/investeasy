// Dec 22, 2026 audit regression tests: API guard + security headers.
// Run: npm test  (node --test, no extra dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readGuardedJsonBody, crossSiteRejection } from "../lib/api-guard.ts";
import nextConfig from "../next.config.ts";

function req(headers = {}, body = "{}") {
  return new Request("https://investeasy.example/api/genie-tts", {
    method: "POST",
    headers: { host: "investeasy.example", "content-type": "application/json", ...headers },
    body,
  });
}

test("same-origin JSON body passes", async () => {
  const r = await readGuardedJsonBody(
    req({ origin: "https://investeasy.example", "sec-fetch-site": "same-origin" }, '{"text":"hi","lang":"en"}'),
    1024,
  );
  assert.equal(r.ok, true);
  assert.match(r.text, /"hi"/);
});

test("cross-site Origin is refused 403", async () => {
  const r = await readGuardedJsonBody(req({ origin: "https://evil.example" }), 1024);
  assert.equal(r.ok, false);
  assert.equal(r.rejection.status, 403);
});

test("Sec-Fetch-Site cross-site/same-site refused even without Origin", () => {
  assert.equal(crossSiteRejection(req({ "sec-fetch-site": "cross-site" }))?.status, 403);
  assert.equal(crossSiteRejection(req({ "sec-fetch-site": "same-site" }))?.status, 403);
  assert.equal(crossSiteRejection(req({ "sec-fetch-site": "same-origin" })), null);
  assert.equal(crossSiteRejection(req({ "sec-fetch-site": "none" })), null);
});

test("opaque Origin 'null' is refused", async () => {
  const r = await readGuardedJsonBody(req({ origin: "null" }), 1024);
  assert.equal(r.ok, false);
  assert.equal(r.rejection.status, 403);
});

test("cross-site Referer-only request is refused", async () => {
  const r = await readGuardedJsonBody(req({ referer: "https://evil.example/page" }), 1024);
  assert.equal(r.ok, false);
  assert.equal(r.rejection.status, 403);
});

test("no origin signal (curl/server test) is allowed", async () => {
  const r = await readGuardedJsonBody(req(), 1024);
  assert.equal(r.ok, true);
});

test("non-JSON content type is refused 415 (forces CORS preflight cross-origin)", async () => {
  const r = await readGuardedJsonBody(req({ "content-type": "text/plain" }), 1024);
  assert.equal(r.ok, false);
  assert.equal(r.rejection.status, 415);
});

test("oversized body is refused 413 while streaming", async () => {
  const r = await readGuardedJsonBody(req({}, JSON.stringify({ text: "x".repeat(5000) })), 1024);
  assert.equal(r.ok, false);
  assert.equal(r.rejection.status, 413);
});

test("body exactly at cap passes, one byte over fails", async () => {
  const atCap = await readGuardedJsonBody(req({}, "x".repeat(64)), 64);
  assert.equal(atCap.ok, true);
  const over = await readGuardedJsonBody(req({}, "x".repeat(65)), 64);
  assert.equal(over.ok, false);
  assert.equal(over.rejection.status, 413);
});

test("security headers cover all routes; API is no-store; X-Powered-By off", async () => {
  assert.equal(nextConfig.poweredByHeader, false);
  const rules = await nextConfig.headers();
  const all = rules.find((r) => r.source === "/:path*");
  assert.ok(all, "all-route header rule exists");
  const byKey = Object.fromEntries(all.headers.map((h) => [h.key, h.value]));
  for (const key of [
    "Content-Security-Policy",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Cross-Origin-Opener-Policy",
    "Cross-Origin-Resource-Policy",
    "Strict-Transport-Security",
  ]) {
    assert.ok(byKey[key], `${key} present`);
  }
  assert.equal(byKey["Strict-Transport-Security"], "max-age=63072000; includeSubDomains; preload");
  const csp = byKey["Content-Security-Policy"];
  // Voice must keep working: Gemini Live websocket + blob AudioWorklet.
  assert.match(csp, /connect-src[^;]*wss:\/\/generativelanguage\.googleapis\.com/);
  assert.match(csp, /worker-src 'self' blob:/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  // Mic stays available to Genie Talk; camera/geo/payment denied.
  assert.match(byKey["Permissions-Policy"], /microphone=\(self\)/);
  assert.match(byKey["Permissions-Policy"], /camera=\(\)/);
  const api = rules.find((r) => r.source === "/api/:path*");
  assert.ok(api, "api header rule exists");
  assert.equal(api.headers.find((h) => h.key === "Cache-Control")?.value, "no-store");
});
