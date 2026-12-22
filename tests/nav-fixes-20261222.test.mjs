import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HASH_VIEWS } from "../lib/hash-route.ts";

const app = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

// Dec 22 re-UAT nav round: anchor scroll under sticky header, Back dead
// (duplicate history entries + stock Back pushing a new entry), sister-app
// links dead in in-app webviews (target="_blank" popups blocked).

test("landing anchors clear the sticky nav (scroll-padding-top)", () => {
  const m = css.match(/html\s*\{[^}]*scroll-padding-top:\s*(\d+)px/);
  assert.ok(m, "html scroll-padding-top must be set");
  // Sticky landing nav / app topbar render ~61px tall; offset must clear it.
  assert.ok(Number(m[1]) >= 68, `scroll-padding-top ${m[1]}px must clear the ~61px sticky bar`);
  // Every in-page anchor href on the landing has a matching element id.
  const anchors = [...landing.matchAll(/href="#([a-z-]+)"/g)].map((x) => x[1]);
  assert.ok(anchors.length >= 4, `expected landing anchors, got ${anchors.length}`);
  for (const id of new Set(anchors)) {
    assert.match(landing, new RegExp(`id="${id}"`), `anchor #${id} needs an element with that id`);
  }
});

test("in-app view change and hash restore scroll to the view heading", () => {
  // setView (explicit nav) and applyHash (Back/Forward/reload) both reset
  // scroll; a carried-over deep scroll made nav/Back look dead.
  const scrollTops = app.match(/window\.scrollTo\(\{ top: 0, left: 0, behavior: "instant" \}\)/g) ?? [];
  assert.ok(scrollTops.length >= 2, `expected scroll-to-top in setView + applyHash, got ${scrollTops.length}`);
  // Browser auto scroll-restoration must not override the reset on Back.
  assert.match(app, /history\.scrollRestoration = "manual"/);
  assert.match(app, /history\.scrollRestoration = "auto"/);
});

test("setView never pushes a duplicate history entry (Back stays alive)", () => {
  assert.match(app, /target === current/);
  assert.match(app, /target === "#home" && current === ""/);
  assert.match(app, /window\.history\.replaceState\(null, "", target\)/);
  assert.match(app, /window\.history\.pushState\(null, "", target\)/);
});

test("stock detail Back consumes its history entry instead of pushing", () => {
  assert.match(app, /stockOpenedInAppRef/);
  assert.match(app, /window\.history\.back\(\)/);
  assert.match(app, /onClick=\{backFromStock\}/);
  // Deep-linked stock (no in-app entry) still falls back to detailFrom.
  assert.match(app, /setView\(detailFrom\)/);
});

test("sister-app links navigate same-tab (no blocked _blank popups)", () => {
  for (const [name, src] of [["landing", landing], ["app", app]]) {
    assert.doesNotMatch(src, /target="_blank"/, `${name} must not use target=_blank`);
    const sister = [...src.matchAll(/href="(https:\/\/(?:indiainvest|pilotfolio)\.vercel\.app\/)"/g)].map((x) => x[1]);
    assert.ok(sister.length >= 2, `${name} sister links missing: ${sister.length}`);
  }
  const total = [...(landing + app).matchAll(/href="https:\/\/(?:indiainvest|pilotfolio)\.vercel\.app\/"/g)].length;
  assert.equal(total, 8, "all 8 sister links (2 landing + 6 app) keep their destinations");
});

test("every nav id and setView target is a valid hash view", () => {
  const navIds = [...app.matchAll(/\{ id: "([a-z0-9]+)", label:/g)].map((x) => x[1]);
  assert.equal(navIds.length, HASH_VIEWS.length, "NAV covers every hash view exactly once");
  for (const id of navIds) assert.ok(HASH_VIEWS.includes(id), `NAV id ${id} must be a hash view`);
  const targets = [...app.matchAll(/setView\("([a-z0-9]+)"/g)].map((x) => x[1]);
  assert.ok(targets.length >= 8);
  for (const t of targets) {
    assert.ok(HASH_VIEWS.includes(t) || t === "stock", `setView("${t}") must resolve to a view`);
  }
  // Landing deep links likewise (also covered in hash-route tests).
  for (const h of [...landing.matchAll(/href="\/app#([a-z0-9]+)"/g)].map((x) => x[1])) {
    assert.ok(HASH_VIEWS.includes(h), `landing #${h} must be a hash view`);
  }
});
