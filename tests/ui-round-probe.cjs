// Targeted probe for the Dec 6 UI round — checks the specific fixes, not the
// whole app (the suites cover that). Run: node tests/ui-round-probe.cjs [BASE_URL]
// Defaults to http://localhost:3107. Exits 1 on any FAIL. — checks the specific fixes, not the
// whole app (the suites cover that). Exits 1 on any FAIL.
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const home = process.env.HOME;
const exe = fs.existsSync(`${home}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`)
  ? `${home}/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell`
  : `${home}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const BASE = process.argv[2] || 'http://localhost:3107';
let failures = 0;
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
}
(async () => {
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => { console.log('PAGE ERROR:', e.message); failures++; });
  await page.goto(BASE + '/app', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  // --- Fix 1/1b/4: signal card — TradeLevels strip, short reason, badge not stretched
  await page.click('.mobile-nav button:has-text("Sample Signals (Dec 24)")');
  await page.waitForTimeout(400);
  const card = await page.evaluate(() => {
    const strip = document.querySelector('.trade-levels');
    if (!strip) return { strip: false };
    const cells = [...strip.querySelectorAll('.trade-level')].map((c) => c.textContent);
    const cardEl = strip.closest('.card');
    const badge = cardEl.querySelector('.badge.bg-primary');
    const badgeRect = badge.getBoundingClientRect();
    const badgeText = badge.querySelector('*') || badge;
    // badge height vs its own text line: stretched if much taller than one line
    const reason = [...cardEl.querySelectorAll('p.small')].map((p) => p.textContent).join(' | ');
    return {
      strip: true, cells,
      badgeH: Math.round(badgeRect.height),
      badgeTextH: Math.round(badge.getBoundingClientRect().height),
      reasonHasEntry: /Entry \$/.test(reason),
      reasonLen: reason.length,
      stripOverflow: strip.scrollWidth > strip.clientWidth,
    };
  });
  check('signal card has TradeLevels strip with 4 cells', card.strip && card.cells.length === 4, JSON.stringify(card.cells));
  check('signal reason no longer restates Entry/Stop/Target', !card.reasonHasEntry);
  check('Score badge not stretched (height close to one line)', card.badgeH <= 28, `badge height ${card.badgeH}px`);
  check('TradeLevels strip fits at 390px (no overflow)', !card.stripOverflow);

  // --- Fix 3: Top 20 header order — Score before Price
  await page.click('.mobile-nav button:has-text("Top 20 Sample Screen")');
  await page.waitForTimeout(400);
  const order = await page.evaluate(() => {
    const ths = [...document.querySelectorAll('.table thead th')].slice(0, 5).map((t) => t.textContent.trim().replace(/\s+/g, ' '));
    return ths;
  });
  check('Top 20 header order is #, Stock, Score, Price, Zone', JSON.stringify(order) === JSON.stringify(['#', 'Stock', 'Score ↑↓', 'Price ↑↓', 'Zone']) || (order[2].startsWith('Score') && order[3].startsWith('Price')), JSON.stringify(order));

  // --- Fix 5: mobile nav scrolls the active button into view
  await page.click('.mobile-nav button:has-text("Journal")');
  await page.waitForTimeout(700); // smooth scroll
  const nav = await page.evaluate(() => {
    const navEl = document.querySelector('.mobile-nav');
    const active = navEl.querySelector('.btn-primary');
    const r = active.getBoundingClientRect();
    const n = navEl.getBoundingClientRect();
    return { btnLeft: Math.round(r.left), btnRight: Math.round(r.right), navLeft: Math.round(n.left), navRight: Math.round(n.right), aria: active.getAttribute('aria-current') };
  });
  check('mobile nav: active Journal button scrolled into view', nav.btnLeft >= nav.navLeft - 1 && nav.btnRight <= nav.navRight + 1, JSON.stringify(nav));
  check('mobile nav active button has aria-current="page"', nav.aria === 'page');

  // --- Fix 6: carousel slides in from the direction of travel
  await page.click('.mobile-nav button:has-text("Learn & Brokers")');
  await page.waitForTimeout(400);
  await page.click('button[aria-label="Next lesson"]');
  await page.waitForTimeout(100);
  const slide = await page.evaluate(() => {
    const el = document.querySelector('.carousel-slide');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { cls: el.className, anim: cs.animationName, key: el.parentElement ? 'keyed' : '' };
  });
  check('learn carousel step slides in (slide-next + animation)', slide && slide.cls.includes('slide-next') && slide.anim.includes('slide-in-right'), JSON.stringify(slide));

  // --- Fix 7: Recompute toast is honest
  await page.click('.mobile-nav button:has-text("Sample Signals (Dec 24)")');
  await page.waitForTimeout(400);
  await page.click('button:has-text("Recompute from Dec 24 sample")');
  await page.waitForTimeout(300);
  const toast = await page.evaluate(() => {
    const t = document.querySelector('.toast-container .toast');
    return t ? t.textContent : null;
  });
  check('Recompute toast names the bundled sample, not a daily refresh', toast && /bundled .* sample only/.test(toast) && /no fresh or live data/.test(toast) && !/daily refresh/.test(toast), toast);

  // --- Fix 8: home signals bar shows values
  await page.click('.mobile-nav button:has-text("Home")');
  await page.waitForTimeout(400);
  const bar = await page.evaluate(() => {
    const bars = [...document.querySelectorAll('.progress-bar')].map((b) => ({ w: b.style.width, txt: b.textContent.trim() }));
    return bars;
  });
  check('home signals bar segments carry their counts', bar.some((b) => b.txt === '8'), JSON.stringify(bar)); // 8 standalone of 9 on Dec 24, 2026 sample

  // --- Fix 2: outline buttons on photo background — contrast of the computed colour
  const contrast = await page.evaluate(() => {
    const btn = document.querySelector('.btn-outline-secondary, .btn-outline-primary');
    if (!btn) return null;
    const cs = getComputedStyle(btn);
    return { color: cs.color, bg: cs.backgroundColor };
  });
  check('outline button colour is the darkened theme colour (light mode)', contrast && contrast.color === 'rgb(73, 80, 87)', JSON.stringify(contrast));

  await browser.close();
  console.log(failures === 0 ? 'RESULT: UI PROBE GREEN.' : `RESULT: UI PROBE ${failures} FAILURE(S).`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.error('PROBE ERROR:', e); process.exit(1); });
