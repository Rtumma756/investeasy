// Nav regression probe (Dec 22 re-UAT): anchor offset under sticky nav,
// in-app view-change scroll-to-top, Back/Forward (duplicate-entry and
// stock-detail loops), sister-app links same-tab, brand/logo home
// scroll-to-top (landing /#free -> logo -> hero, Back -> Free section;
// app brand -> #home, Back -> previous view).
// Run against a local server: node tests/nav-regression-probe.cjs [BASE_URL]
// Exits 1 on any FAIL. Sister destinations are intercepted locally so the
// probe never depends on (or loads) the live sister apps.
const { chromium } = require('playwright-core');
const fs = require('fs');
const home = process.env.HOME;
const exe = fs.existsSync(`${home}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`)
  ? `${home}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`
  : `${home}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const BASE = process.argv[2] || 'http://localhost:3219';
let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
}
(async () => {
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { console.log('PAGE ERROR:', e.message); failures++; });

  // 1. Landing anchors: heading lands below the sticky nav, not under it.
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  for (const id of ['features', 'how-it-works', 'free']) {
    await page.click(`.landing-nav a[href="#${id}"]`);
    await page.waitForTimeout(500);
    const r = await page.evaluate((i) => ({
      hash: location.hash,
      headingTop: Math.round(document.getElementById(i).querySelector('h2').getBoundingClientRect().top),
      navBottom: Math.round(document.querySelector('.landing-nav').getBoundingClientRect().bottom),
    }), id);
    check(`anchor #${id} heading clears sticky nav`, r.hash === `#${id}` && r.headingTop >= r.navBottom, JSON.stringify(r));
  }

  // 2. In-app view change from a deep scroll starts at the heading.
  await page.goto(BASE + '/app#top500', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => scrollTo(0, 2500));
  await page.click('.app-sidebar button:has-text("Sample Signals")');
  await page.waitForTimeout(600);
  let r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('view change scrolls to top', r.hash === '#signals' && r.scrollY === 0, JSON.stringify(r));

  // 3. Clicking the already-active nav adds no duplicate entry: one Back
  //    press leaves the view (previously Back appeared dead).
  await page.click('.app-sidebar button:has-text("Sample Signals")');
  await page.waitForTimeout(300);
  await page.goBack();
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('Back after active-nav click returns to previous view at top', r.hash === '#top500' && r.scrollY === 0, JSON.stringify(r));
  await page.goForward();
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash }));
  check('Forward restores Signals', r.hash === '#signals', JSON.stringify(r));

  // 4. Stock detail: in-app Back consumes the entry, so browser Back does
  //    not loop back into the stock.
  await page.goto(BASE + '/app#top20', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.click('button[aria-label^="View "]');
  await page.waitForTimeout(500);
  check('stock detail opens', (await page.evaluate(() => location.hash)).startsWith('#stock/'));
  await page.click('button:has-text("← Back to")');
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('in-app Back returns to Top 20 at top', r.hash === '#top20' && r.scrollY === 0, JSON.stringify(r));
  await page.goBack();
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash }));
  check('browser Back after in-app Back does not reopen stock', !r.hash.startsWith('#stock/'), JSON.stringify(r));

  // 5. Landing deep link -> in-app nav -> Back -> Back to landing -> Forward.
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.click('a:has-text("See all sample signals")');
  await page.waitForTimeout(800);
  check('landing CTA lands on Signals', page.url().endsWith('/app#signals'), page.url());
  await page.click('.app-sidebar button:has-text("Paper Trading")');
  await page.waitForTimeout(500);
  await page.goBack();
  await page.waitForTimeout(600);
  check('Back returns to Signals', page.url().endsWith('/app#signals'), page.url());
  await page.goBack();
  await page.waitForTimeout(600);
  check('Back returns to landing', new URL(page.url()).pathname === '/', page.url());
  await page.goForward();
  await page.waitForTimeout(600);
  check('Forward returns to Signals', page.url().endsWith('/app#signals'), page.url());

  // 6. Sister links: same-tab navigation (no _blank popup to be blocked),
  //    and browser Back returns here. Destinations intercepted locally.
  await ctx.route('https://indiainvest.vercel.app/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>IndiaInvest stub</title>stub' }));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const targets = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="https://indiainvest"], a[href^="https://pilotfolio"]')].map((a) => a.target));
  check('landing sister links have no _blank target', targets.length === 2 && targets.every((t) => t === ''), JSON.stringify(targets));
  await page.click('a:has-text("Open IndiaInvest")');
  await page.waitForTimeout(800);
  check('sister link navigates same tab', page.url().startsWith('https://indiainvest.vercel.app'), page.url());
  await page.goBack();
  await page.waitForTimeout(600);
  check('Back from sister app returns to landing', new URL(page.url()).pathname === '/', page.url());

  // 7. Landing logo from /#free scrolls to the hero; Back restores the
  //    Free section, Forward returns to the hero at the top. Clicking
  //    the logo already at the top adds no duplicate entry.
  // Human path from the defect: Free anchor (settled), then logo.
  // (A same-document goto('/#free') entry saves a mid-animation scroll
  // position in headless Chromium, so Back lands offset — a probe
  // artefact, not the user sequence; deep-link load is covered by the
  // phone section below, where the Free nav link is hidden.)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.click('.landing-nav a[href="#free"]');
  await page.waitForTimeout(1600);
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('landing /#free lands scrolled at Free', r.hash === '#free' && r.scrollY > 0, JSON.stringify(r));
  await page.click('.landing-brand');
  await page.waitForTimeout(400);
  r = await page.evaluate(() => ({
    path: location.pathname, hash: location.hash, scrollY: Math.round(scrollY),
    heroTop: Math.round(document.getElementById('landing-title').getBoundingClientRect().top),
  }));
  check('landing logo scrolls to hero at /', r.path === '/' && r.hash === '' && r.scrollY === 0 && r.heroTop >= 0 && r.heroTop < 900, JSON.stringify(r));
  await page.goBack();
  await page.waitForTimeout(1600); // scroll restoration animates (smooth); assert settled
  r = await page.evaluate(() => ({
    hash: location.hash, scrollY: Math.round(scrollY),
    freeTop: Math.round(document.getElementById('free-title').getBoundingClientRect().top),
  }));
  check('Back after logo returns to Free section', r.hash === '#free' && r.scrollY > 0 && r.freeTop >= 61 && r.freeTop < 200, JSON.stringify(r));
  await page.goForward();
  await page.waitForTimeout(1600); // smooth restoration to the top
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('Forward after logo Back returns to hero top', r.hash === '' && r.scrollY === 0, JSON.stringify(r));
  await page.click('.landing-brand');
  await page.waitForTimeout(300);
  await page.goBack();
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash }));
  check('logo at top adds no duplicate entry (Back still reaches #free)', r.hash === '#free', JSON.stringify(r));

  // 8. App brand: from Signals (deep scroll) -> #home at top, Back ->
  //    Signals; from Home deep scroll -> top with no duplicate entry.
  await page.goto(BASE + '/app#signals', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.evaluate(() => scrollTo(0, 1200));
  await page.click('.sidebar-brand');
  await page.waitForTimeout(500);
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('app brand from Signals goes #home at top', r.hash === '#home' && r.scrollY === 0, JSON.stringify(r));
  await page.goBack();
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('Back after app brand returns to Signals at top', r.hash === '#signals' && r.scrollY === 0, JSON.stringify(r));
  await page.goForward();
  await page.waitForTimeout(600);
  await page.evaluate(() => scrollTo(0, 1200));
  await page.click('.sidebar-brand');
  await page.waitForTimeout(500);
  r = await page.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('app brand on Home deep scroll returns to top', r.hash === '#home' && r.scrollY === 0, JSON.stringify(r));
  await page.goBack();
  await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ hash: location.hash }));
  check('app brand on Home adds no duplicate entry (Back reaches Signals)', r.hash === '#signals', JSON.stringify(r));

  // 9. Phone 390px: landing logo from /#free and mobile app brand.
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const m = await ctx2.newPage();
  m.on('pageerror', (e) => { console.log('PAGE ERROR (mobile):', e.message); failures++; });
  await m.goto(BASE + '/#free', { waitUntil: 'networkidle' });
  await m.waitForTimeout(500);
  await m.click('.landing-brand');
  await m.waitForTimeout(400);
  r = await m.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('phone landing logo scrolls to hero', r.hash === '' && r.scrollY === 0, JSON.stringify(r));
  await m.goBack();
  await m.waitForTimeout(1600);
  r = await m.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('phone Back after logo returns to #free', r.hash === '#free' && r.scrollY > 0, JSON.stringify(r));
  await m.goto(BASE + '/app#paper', { waitUntil: 'networkidle' });
  await m.waitForTimeout(500);
  await m.evaluate(() => scrollTo(0, 900));
  await m.click('.app-brand-mobile');
  await m.waitForTimeout(500);
  r = await m.evaluate(() => ({ hash: location.hash, scrollY: Math.round(scrollY) }));
  check('phone app brand goes #home at top', r.hash === '#home' && r.scrollY === 0, JSON.stringify(r));
  await ctx2.close();

  await browser.close();
  console.log(failures ? `${failures} FAILURES` : 'ALL PASS');
  process.exit(failures ? 1 : 0);
})();
