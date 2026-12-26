// Preview/production data isolation (2026-12-25): browser storage keys
// are namespaced by VERCEL_ENV; production keeps the legacy keys
// byte-for-byte (no migration); ambiguous env fails closed (null key =
// nothing read or written). Run: node --test tests/isolation.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  resolveDataEnv, namespacedKey, currentDataEnv, storageKey, dataEnvBanner,
} from "../lib/data-env.mjs";

const LEGACY_KEYS = ["investeasy-paper", "investeasy-theme"];

test("isolation: production keeps every legacy key unchanged", () => {
  for (const k of LEGACY_KEYS) assert.equal(namespacedKey(k, "production"), k);
});

test("isolation: preview/development namespaces are distinct from production and each other", () => {
  for (const k of LEGACY_KEYS) {
    assert.equal(namespacedKey(k, "preview"), `${k}:preview`);
    assert.equal(namespacedKey(k, "development"), `${k}:development`);
    assert.notEqual(namespacedKey(k, "preview"), namespacedKey(k, "production"));
  }
});

test("isolation: simulated shared browser — preview write never touches production key", () => {
  const store = new Map();
  const write = (env, k, v) => { const key = namespacedKey(k, env); if (key) store.set(key, v); };
  const read = (env, k) => { const key = namespacedKey(k, env); return key ? store.get(key) : undefined; };
  for (const k of LEGACY_KEYS) write("production", k, "prod-value");
  for (const k of LEGACY_KEYS) write("preview", k, "preview-value");
  for (const k of LEGACY_KEYS) {
    assert.equal(read("production", k), "prod-value");
    assert.equal(read("preview", k), "preview-value");
    assert.equal(read("development", k), undefined);
  }
});

test("isolation: ambiguous env fails closed (null key, no fallback namespace)", () => {
  assert.equal(resolveDataEnv("", "production"), null);
  assert.equal(resolveDataEnv(undefined, "production"), null);
  assert.equal(resolveDataEnv("staging", "production"), null);
  assert.equal(resolveDataEnv("staging", "development"), null);
  for (const k of LEGACY_KEYS) assert.equal(namespacedKey(k, null), null);
  assert.equal(storageKey(LEGACY_KEYS[0], { VERCEL_ENV: "", NODE_ENV: "production" }), null);
  assert.equal(storageKey(LEGACY_KEYS[0], { NODE_ENV: "production" }), null);
});

test("isolation: env resolution — VERCEL_ENV wins, baked client env, local dev/test = development", () => {
  assert.equal(resolveDataEnv(" Preview ", "production"), "preview");
  assert.equal(resolveDataEnv("production", "development"), "production");
  assert.equal(resolveDataEnv("", "development"), "development");
  assert.equal(resolveDataEnv("", "test"), "development");
  assert.equal(currentDataEnv({ VERCEL_ENV: "preview", NEXT_PUBLIC_DATA_ENV: "production", NODE_ENV: "production" }), "preview");
  assert.equal(currentDataEnv({ NEXT_PUBLIC_DATA_ENV: "preview", NODE_ENV: "production" }), "preview");
  assert.equal(storageKey(LEGACY_KEYS[0], { NEXT_PUBLIC_DATA_ENV: "preview", NODE_ENV: "production" }), `${LEGACY_KEYS[0]}:preview`);
  assert.equal(storageKey(LEGACY_KEYS[0], { NEXT_PUBLIC_DATA_ENV: "production", NODE_ENV: "production" }), LEGACY_KEYS[0]);
});

test("isolation: banner labels preview/development/ambiguous, silent in production", () => {
  assert.equal(dataEnvBanner("production", "Demo"), null);
  assert.match(dataEnvBanner("preview", "Demo").text, /Preview data — separate from production/);
  assert.match(dataEnvBanner("development", "Demo").text, /Development data/);
  assert.match(dataEnvBanner(null, "Demo").text, /Storage disabled/);
});

test("isolation: no storage call site uses a literal legacy key directly", () => {
  const roots = ["app", "lib", "components"];
  const files = [];
  const walk = (d) => { for (const e of readdirSync(d)) { const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e)) files.push(p); } };
  for (const r of roots) walk(r);
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    for (const k of LEGACY_KEYS) {
      assert.ok(!new RegExp(`(localStorage|sessionStorage)\.(getItem|setItem|removeItem)\\(\\s*["']${k}["']`).test(src),
        `${f} must not access legacy key ${k} directly`);
      assert.ok(!src.includes(`indexedDB.open("${k}"`), `${f} must not open legacy IndexedDB ${k} directly`);
    }
  }
});

test("isolation: client env reads stay literal so Next inlines the baked value", () => {
  const src = readFileSync("lib/data-env.mjs", "utf8");
  assert.ok(src.includes("process.env.NEXT_PUBLIC_DATA_ENV"));
  assert.ok(src.includes("process.env.NODE_ENV"));
});
