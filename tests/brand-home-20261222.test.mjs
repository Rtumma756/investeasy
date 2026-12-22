import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleBrandHomeClick } from "../lib/brand-home.ts";

const app = readFileSync(new URL("../components/InvestEasyApp.tsx", import.meta.url), "utf8");
const landing = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const brandLink = readFileSync(new URL("../components/BrandHomeLink.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

// Dec 22 re-UAT defect: from landing /#free, clicking the InvestEasy
// logo changed the URL to / but the viewport stayed on the Free
// section; Back restored /#free. The shared handler must scroll to
// the hero while keeping that Back behaviour, on landing and app.

function fakeEnv({ pathname = "/", hash = "", search = "", scrollY = 0 } = {}) {
  const calls = { push: [], scroll: [] };
  return {
    calls,
    env: {
      location: { pathname, hash, search },
      history: { pushState: (data, unused, url) => calls.push.push(url) },
      scrollY,
      scrollTo: (opts) => calls.scroll.push(opts),
    },
  };
}
const click = (extra = {}) => ({
  button: 0,
  prevented: false,
  preventDefault() { this.prevented = true; },
  ...extra,
});

test("landing logo from /#free pushes / (Back keeps the section) and scrolls top", () => {
  const { env, calls } = fakeEnv({ hash: "#free", scrollY: 2400 });
  const e = click();
  assert.equal(handleBrandHomeClick(e, "/", undefined, env), true);
  assert.equal(e.prevented, true);
  assert.deepEqual(calls.push, ["/"], "new entry for / so Back returns to /#free");
  assert.deepEqual(calls.scroll, [{ top: 0, left: 0, behavior: "instant" }]);
});

test("landing logo scrolled with no hash pushes / then scrolls top", () => {
  const { env, calls } = fakeEnv({ scrollY: 1800 });
  assert.equal(handleBrandHomeClick(click(), "/", undefined, env), true);
  assert.deepEqual(calls.push, ["/"]);
  assert.equal(calls.scroll.length, 1);
});

test("landing logo already bare at the top adds no duplicate entry", () => {
  const { env, calls } = fakeEnv({ scrollY: 0 });
  assert.equal(handleBrandHomeClick(click(), "/", undefined, env), true);
  assert.deepEqual(calls.push, [], "no duplicate entry to make Back look dead");
  assert.deepEqual(calls.scroll, [{ top: 0, left: 0, behavior: "instant" }]);
});

test("modified clicks and other paths keep default navigation", () => {
  for (const extra of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    const { env, calls } = fakeEnv({ hash: "#free", scrollY: 2400 });
    const e = click(extra);
    assert.equal(handleBrandHomeClick(e, "/", undefined, env), false, JSON.stringify(extra));
    assert.equal(e.prevented, false);
    assert.deepEqual(calls.push, []);
    assert.deepEqual(calls.scroll, []);
  }
  const { env, calls } = fakeEnv({ pathname: "/app", hash: "#signals", scrollY: 900 });
  assert.equal(handleBrandHomeClick(click(), "/", undefined, env), false);
  assert.deepEqual(calls.push, []);
  assert.deepEqual(calls.scroll, []);
});

test("app brand routes through onHome (setView home history/scroll rules)", () => {
  let homes = 0;
  const e = click();
  assert.equal(handleBrandHomeClick(e, "/app", () => { homes++; }), true);
  assert.equal(e.prevented, true);
  assert.equal(homes, 1);
});

test("landing + app brands are wired to the shared handler", () => {
  // Landing brand is the shared link component, still href="/" with
  // the same visible label; no bare logo Link remains.
  assert.match(landing, /<BrandHomeLink href="\/" className="landing-brand text-decoration-none">InvestEasy<\/BrandHomeLink>/);
  assert.doesNotMatch(landing, /<Link href="\/" className="landing-brand/);
  assert.match(brandLink, /handleBrandHomeClick\(e, href\)/);
  assert.match(brandLink, /aria-label="InvestEasy home"/);
  // App: sidebar + mobile topbar brands are home buttons via setView,
  // so another view pushes #home and already-home canonicalises.
  const appBrands = app.match(/handleBrandHomeClick\(e, "\/app", \(\) => setView\("home"\)\)/g) ?? [];
  assert.equal(appBrands.length, 2, "sidebar + mobile app brands both wired");
  assert.match(app, /className="sidebar-brand brand-home-button" aria-label="InvestEasy home"/);
  assert.match(app, /className="app-brand-mobile brand-home-button d-lg-none me-1" aria-label="InvestEasy home"/);
  // 44px touch target for the new brand buttons.
  assert.match(css, /\.brand-home-button \{[^}]*min-height: 44px/);
});

test("anchors, deep links, sister links and labels are untouched", () => {
  for (const id of ["features", "how-it-works", "free"]) {
    assert.match(landing, new RegExp(`href="#${id}"`), `landing anchor #${id}`);
    assert.match(landing, new RegExp(`id="${id}"`), `landing section #${id}`);
  }
  for (const href of ["/app#signals", "/app#top20", "/app#paper"]) {
    assert.ok(landing.includes(`href="${href}"`), `deep link ${href}`);
  }
  assert.doesNotMatch(landing + app, /target="_blank"/, "sister links stay same-tab");
  for (const label of ["Beta", "Paper-only", "never advice", "Nov 25"]) {
    assert.ok(landing.includes(label), `landing label ${label}`);
    assert.ok(app.includes(label), `app label ${label}`);
  }
});
