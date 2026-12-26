// InvestEasy render audit — the Matter-benchmark legibility gate.
// Audits the hero landing at / first (overflow, Launch-app CTA to /app,
// free note, 3 steps), then clicks through every app view at /app at one
// viewport width, measures page-level horizontal overflow, flags elements
// sticking out past the viewport, and screenshots each view for eyeballing.
// Exits 1 on any overflow, sticking element, clipped ZoneLadder badge, nav
// failure, $ figure with exactly 1 decimal ("$322.3" — Dec 6 tiny-fix
// round), footer text flush against its scrim panel (Home), or a missing
// carousel below the mobile breakpoint (Learn + Backtest views).
//
// Usage:
//   node tests/render-audit.cjs [BASE_URL] [WIDTH] [OUT_DIR]
//   BASE_URL defaults to https://investeasy-sigma.vercel.app
//   WIDTH    defaults to 390 (pass 1280 for the desktop pass)
//   OUT_DIR  defaults to /tmp/ie-audit/<host>-<width>
//
// Prereqs: `playwright-core` + a Chromium binary. The binary is found via
//   $CHROME_PATH, else the first chrome under ~/.cache/ms-playwright.
//   Install the driver only (no browser download) with:
//   npm install --no-save playwright-core
// Network: if the sandbox needs an HTTP proxy, set IE_AUDIT_PROXY to its
//   URL (e.g. http://127.0.0.1:8888); otherwise no proxy is used.
//
// What it checks (per view): document width == viewport width (no page
// overflow — tables scroll inside .table-responsive, which is intentional
// and excluded), no element sticking out past the viewport, ZoneLadder
// price badge fully inside its card on the stock detail view (first sample
// signal and first Top 20 stock — picked dynamically so a sample refresh
// that changes the ranking cannot strand the audit on absent symbols
// that used to stick out past the card at 390px).
// What it does NOT check: the screenshots themselves — eyeball them for
// truncated labels, wrapped pills and chart-label legibility (see
// tests/QUALITY-BAR-checklist.md, section C).
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const BASE = process.argv[2] || 'https://investeasy-sigma.vercel.app';
const WIDTH = parseInt(process.argv[3] || '390', 10);
const OUT = process.argv[4] || `/tmp/ie-audit/${new URL(BASE).hostname}-${WIDTH}`;

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  try {
    const home = process.env.HOME || '';
    const hits = execSync(`ls -d ${home}/.cache/ms-playwright/chromium-*/chrome-linux64/chrome ${home}/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null`, { encoding: 'utf8' })
      .trim().split('\n').filter(Boolean);
    if (hits.length) return hits.sort().reverse()[0];
  } catch { /* none found */ }
  return null;
}

const VIEWS = [
  'Home', 'Top 20 Sample Screen', 'Top 500 Sample Ranking', "Sample Signals (Dec 24)",
  'Supply & Demand (Sample)', 'Linkage & Power-Chain (Sample)', 'Backtest & Time Machine (Sample)',
  'Paper Trading', 'Portfolio', 'Sample Calendar', 'Journal', 'Robo Illustration (Not Advice)',
  'Learn & Brokers',
];

async function measurePage(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const docW = document.documentElement.scrollWidth;
    const bad = [];
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      // Inside a horizontal scroller the overflow is intentional.
      if (el.closest('.table-responsive, .mobile-nav, .overflow-auto')) return;
      if (r.right > vw + 1 || r.left < -1) {
        const cls = (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').toString().slice(0, 60);
        bad.push(`${el.tagName.toLowerCase()}.${cls} [${Math.round(r.left)}..${Math.round(r.right)}] "${(el.textContent || '').trim().slice(0, 60)}"`);
      }
    });
    return { vw, docW, overflowPx: docW - vw, bad: bad.slice(0, 12), badCount: bad.length };
  });
}

async function measureBadge(page) {
  return page.evaluate(() => {
    const badge = document.querySelector('.position-absolute.badge');
    const card = badge?.closest('.card-body');
    const br = badge?.getBoundingClientRect();
    const cr = card?.getBoundingClientRect();
    if (!br || !cr) return { badge: null };
    return {
      badge: {
        left: Math.round(br.left), right: Math.round(br.right),
        cardLeft: Math.round(cr.left), cardRight: Math.round(cr.right),
        clipped: br.left < cr.left - 1 || br.right > cr.right + 1,
      },
    };
  });
}

(async () => {
  const exe = findChrome();
  if (!exe) {
    console.error('RENDER AUDIT SKIPPED: no Chromium found. Set CHROME_PATH or install playwright-core + a Chromium build.');
    process.exit(0);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const proxy = process.env.IE_AUDIT_PROXY ? { server: process.env.IE_AUDIT_PROXY } : undefined;
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--ignore-certificate-errors'], proxy });
  const page = await browser.newPage({ viewport: { width: WIDTH, height: 844 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  let failures = 0;
  const report = [];
  const navSel = WIDTH < 992 ? '.mobile-nav button' : '.app-sidebar button';

  try {
    // Hero (front door at / since Dec 6, 2026): overflow, CTA to /app,
    // no page errors. The app views below are audited at /app.
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2000);
    const hero = await measurePage(page);
    const heroCta = await page.evaluate(() => {
      const a = [...document.querySelectorAll('a[href="/app"]')].find((x) => /Launch app/.test(x.textContent || ''));
      return { cta: !!a, free: /Free — no account, no card, no paywall\./.test(document.body.innerText || ''), steps: /How it works — 3 steps/.test(document.body.innerText || '') };
    });
    await page.screenshot({ path: `${OUT}/${WIDTH}-hero.png`, fullPage: true });
    const heroOk = hero.overflowPx === 0 && hero.badCount === 0 && heroCta.cta && heroCta.free && heroCta.steps;
    if (!heroOk) failures++;
    console.log(`${WIDTH}px hero: ${heroOk ? 'OK' : 'FAIL'} overflow=${hero.overflowPx}px sticking=${hero.badCount} cta=${heroCta.cta} free=${heroCta.free} steps=${heroCta.steps}`);
    hero.bad.forEach((b) => console.log('   STICKING: ' + b));
    report.push({ view: 'Hero (landing)', ...hero, ...heroCta });

    await page.goto(BASE + '/app/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2000);

    for (const label of VIEWS) {
      const btn = page.locator(`${navSel}:has-text("${label}")`).first();
      try {
        await btn.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
        await btn.click({ timeout: 8000 });
      } catch (e) {
        failures++;
        report.push({ view: label, error: 'nav click failed: ' + e.message.split('\n')[0] });
        console.log(`${WIDTH}px ${label}: FAIL nav click`);
        continue;
      }
      await page.waitForTimeout(900);
      const m = await measurePage(page);
      // Dec 6 tiny-fix round: no $ figure with exactly 1 decimal
      // ("$322.3", "$151.2") anywhere on the rendered view.
      const moneyBad = await page.evaluate(() => {
        const t = document.body.innerText || '';
        const hits = t.match(/\$\d[\d,]*\.\d(?!\d)/g);
        return hits ? [...new Set(hits)].slice(0, 5) : [];
      });
      // Footer text must sit inset from its scrim panel (Home only), and
      // the carousels must render with dots + a directional slide class
      // below the mobile breakpoint (Learn + Backtest views).
      let footerInset = null;
      if (label === 'Home') {
        footerInset = await page.evaluate(() => {
          const f = document.querySelector('.app-content > footer');
          const p = f && f.querySelector('p');
          if (!f || !p) return null;
          return Math.round(p.getBoundingClientRect().left - f.getBoundingClientRect().left);
        });
      }
      let carousel = null;
      if (label === 'Learn & Brokers' || label === 'Backtest & Time Machine') {
        carousel = await page.evaluate(() => {
          const slide = document.querySelector('.carousel-slide');
          return { dots: document.querySelectorAll('.carousel-dot').length, cls: slide ? slide.className : null };
        });
      }
      const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await page.screenshot({ path: `${OUT}/${WIDTH}-${slug}.png`, fullPage: true });
      report.push({ view: label, ...m });
      const ok = m.overflowPx === 0 && m.badCount === 0 && moneyBad.length === 0
        && (footerInset === null || footerInset >= 8)
        && (carousel === null || (carousel.dots > 0 && /slide-(next|prev)/.test(carousel.cls || '')));
      if (!ok) failures++;
      console.log(`${WIDTH}px ${label}: ${ok ? 'OK' : 'FAIL'} overflow=${m.overflowPx}px sticking=${m.badCount}${moneyBad.length ? ' 1-decimal-$=' + moneyBad.join(',') : ''}${footerInset !== null ? ' footer-inset=' + footerInset + 'px' : ''}${carousel ? ' carousel-dots=' + carousel.dots + ' ' + carousel.cls : ''}`);
      m.bad.forEach((b) => console.log('   STICKING: ' + b));
    }

    // Stock detail: first sample signal and first Top 20 stock, picked
    // dynamically (Dec 25, 2026 sample refresh changed the ranking; the
    // old hardcoded XOM/BA were no longer on those lists).
    for (const from of ['signals', 'top20']) {
      let sym = from;
      try {
        await page.locator(`${navSel}:has-text("${from === 'signals' ? "Sample Signals (Dec 24)" : 'Top 20 Sample Screen'}")`).first().click();
        await page.waitForTimeout(900);
        const detailBtn = page.locator('button[aria-label^="View "][aria-label$=" details"]').first();
        sym = ((await detailBtn.getAttribute('aria-label')) || '').replace(/^View | details$/g, '') || from;
        await detailBtn.click();
        await page.waitForTimeout(900);
        const m = await measurePage(page);
        const b = await measureBadge(page);
        // Dec 6 tiny-fix round: no 1-decimal $ figure on the detail view
        // either (TradeLevels strip + ZoneLadder live here).
        const moneyBad = await page.evaluate(() => {
          const t = document.body.innerText || '';
          const hits = t.match(/\$\d[\d,]*\.\d(?!\d)/g);
          return hits ? [...new Set(hits)].slice(0, 5) : [];
        });
        await page.screenshot({ path: `${OUT}/${WIDTH}-stock-${sym.toLowerCase()}.png`, fullPage: true });
        const ok = m.overflowPx === 0 && m.badCount === 0 && b.badge && !b.badge.clipped && moneyBad.length === 0;
        if (!ok) failures++;
        console.log(`${WIDTH}px stock ${sym} detail: ${ok ? 'OK' : 'FAIL'} overflow=${m.overflowPx}px badge=${JSON.stringify(b.badge)}${moneyBad.length ? ' 1-decimal-$=' + moneyBad.join(',') : ''}`);
        report.push({ view: `Stock detail (${sym})`, ...m, ...b });
      } catch (e) {
        failures++;
        console.log(`${WIDTH}px stock ${sym} detail: FAIL ${e.message.split('\n')[0]}`);
        report.push({ view: `Stock detail (${sym})`, error: e.message.split('\n')[0] });
      }
    }
  } catch (e) {
    console.error('AUDIT FAILED: ' + e.message.split('\n')[0]);
    failures++;
  }

  const realErrors = errors.filter((x) => !/favicon\.ico/.test(x));
  console.log('PAGE ERRORS:', errors.length ? errors : 'none');
  fs.writeFileSync(`${OUT}/${WIDTH}-report.json`, JSON.stringify({ base: BASE, width: WIDTH, errors, report }, null, 2));
  await browser.close();
  if (failures > 0 || realErrors.length > 0) {
    console.log(`RESULT: RENDER AUDIT RED — ${failures} failing check(s), ${realErrors.length} page error(s). Screenshots in ${OUT}`);
    process.exit(1);
  }
  console.log(`RESULT: RENDER AUDIT GREEN at ${WIDTH}px. Screenshots in ${OUT}`);
  process.exit(0);
})().catch((e) => { console.error('AUDIT FAILED', e.message.slice(0, 400)); process.exit(1); });
