// Hardening guard (2026-12-26): no duplicated frozen copy/header;
// stored paper state is entry-validated. Source-pinned.
import assert from "node:assert";
import { readFileSync } from "node:fs";
const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
assert.doesNotMatch(page, /frozen, frozen/);
const cfg = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
assert.equal((cfg.match(/X-Frame-Options/g) ?? []).length, 1);
const app = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
assert.match(app, /fin\(x\.shares\) && fin\(x\.avgCost\)/);
assert.match(app, /fin\(g\.trigger\)/);
console.log("hardening OK");
