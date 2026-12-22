# InvestEasy — Audit QA Report (Dec 22, 2026)

Preview QA only. **No promotion, no merge.** Signals/paper only, never advice.
Low Vercel burn: one Preview deployment, minimal probes.

- Branch: `investeasy-audit-fix-20261222` (base `genie-gemini-4-live` @ `d0dda64`;
  `main` is one commit behind that base — the Genie Gemini-4-Live commit)
- Code commit deployed: `4d3679c72394e20e3c08d3f289466953461e46d1`
  (this report is a later docs-only commit on the same branch)
- Preview: https://investeasy-cn604crof-rtumma756.vercel.app
  (deployment `dpl_MPHkKUHy3BaXYWgac1CKCkXfWzt9`, target: null = Preview, READY)
- Production https://investeasy-sigma.vercel.app untouched (verified: still
  serves the older title, no audit headers)

## Scope checked first (before writing CSP)

- Routes: `/` (static), `/api/genie-live-token` (GET + POST),
  `/api/genie-tts` (POST). No other pages/APIs.
- Voice: Gemini Live via `@google/genai` SDK → WebSocket to
  `generativelanguage.googleapis.com`; mic capture AudioWorklet loaded from a
  `blob:` URL (`lib/genie-live.ts`); TTS audio returned as base64 PCM and
  played via AudioContext; browser SpeechRecognition/speechSynthesis fallback.
- Other needs: inline theme script + Next inline bootstrap/flight scripts,
  inline style props, `/market-bg.jpg` (self), blob: JSON config download,
  localStorage paper portfolio. No external fonts/images/frames/form posts,
  no auth cookies, no database.

## Changes

1. **Security headers, all routes** (`next.config.ts`): CSP (see below),
   `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
   `Referrer-Policy: strict-origin-when-cross-origin`,
   `Permissions-Policy: camera=(), microphone=(self), geolocation=(), payment=(), usb=()`
   (microphone kept for Genie Talk), COOP/CORP `same-origin`, HSTS.
   `/api/*` additionally `Cache-Control: no-store`.
   `poweredByHeader: false` (no `X-Powered-By`).
   CSP: `default-src 'self'`; `script-src/style-src 'self' 'unsafe-inline'`
   (Next inline scripts + theme script + style props; a nonce CSP would force
   dynamic rendering/CPU on a static page — residual, below);
   `connect-src 'self' https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com`;
   `worker-src 'self' blob:` (AudioWorklet); `img/media/font-src` self+data/blob;
   `object-src 'none'`, `base-uri/form-action 'self'`, `frame-ancestors 'none'`.
2. **CSRF + body cap on both mutating APIs** (`lib/api-guard.ts`, used by both
   POST routes — they spend free-tier Gemini quota): same-origin only
   (Origin must match Host; `Sec-Fetch-Site: cross-site/same-site` refused;
   opaque `Origin: null` refused; cross-site Referer refused), JSON-only
   (415 otherwise — forces a CORS preflight cross-origin), streaming body cap
   (token 1 KB, TTS 32 KB → 413). Error shapes unchanged in style
   (`{error, reason}`); same-origin client behaviour unchanged.
3. **Honest labels**: Beta badge + "Sample data as of Nov 25, 2026 — not live
   quotes" now always visible in the topbar (was hidden below md), Beta in
   sidebar/footer/title/metadata; home alert now says "Stale sample data …
   every figure is frozen at that date". Fixed overclaims: "live FX rate" →
   sample FX rate, robo "live signals" → sample signals (page + Genie answer),
   signals "(latest daily refresh)"/recompute toast → bundled sample wording,
   Genie Live tool description "live data/fresh numbers" → bundled sample.
   Paper-only / not-advice labelling was already strong and is unchanged.
4. **44px touch targets** (`app/globals.css`): `.btn/.btn-sm`, sidebar/mobile
   nav, form controls/select/range, `details > summary`, carousel dots
   (34→44), modal close (→44×44), Genie FAB/end/live-more. Inline text links
   exempt. Previous mobile-only 40/34/32px values raised to 44.
5. **Overflow guard**: `html, body { overflow-x: clip; max-width: 100% }`
   (`clip` preserves sticky sidebar/topbar; wide tables already scroll inside
   `.table-responsive`).
6. **Zero logic diff**: `lib/engine.ts`, `lib/data.ts`, `lib/types.ts`
   untouched — scoring, backtest, paper-trading, signals unchanged.
   `lib/genie.ts`/`lib/genie-live.ts` diffs are label text only.

## Evidence

- `npm test` — 10/10 pass (`tests/audit-20261222.test.mjs`): guard
  same-origin/cross-site/Sec-Fetch-Site/opaque-origin/Referer/415/413/at-cap,
  header set + CSP voice allowances + `poweredByHeader: false`.
- `npx tsc --noEmit` clean; `npm run build` clean (Next 16.4.6; `/` static,
  both APIs dynamic).
- Local production server probes: `/` 200 with full header set, no
  `X-Powered-By`; API GET 200 `Cache-Control: no-store`; cross-site POST 403;
  text/plain POST 415; oversized TTS body 413; same-origin token/TTS reach the
  route (503 `not_configured` locally — no key on the VM); bad model 400
  (allowlist intact); Beta/stale-sample/never-advice labels in rendered HTML.
- Preview probes (minimal): `/` 200 with the same CSP/header set, labels
  present ("InvestEasy Beta", "Stale sample data", "Paper-only",
  "never advice"); `GET /api/genie-live-token` 200 `{"configured":true}`;
  cross-site POST 403 `cross_site_request`. Same-origin TTS/token minting was
  deliberately not exercised on the Preview to avoid spending free-tier quota;
  that path is proven locally and by unit tests.

## Residuals / not claimed

- CSP keeps `'unsafe-inline'` for scripts/styles (static page; nonce CSP =
  dynamic rendering + CPU). No `unsafe-eval`.
- No rate limiting on the Genie APIs beyond same-origin + body cap + model
  allowlist + upstream 429 handling; a same-origin abuser can still burn
  free-tier quota (hard stop at 429, no charge — always-free holds).
- Requests with no Origin/Sec-Fetch-Site/Referer (curl) are allowed by the
  guard — browsers always send Origin on POST fetch, so the CSRF vector is
  closed; this is not authentication.
- Real-phone voice (mic, AudioWorklet under the new CSP, Gemini Live
  websocket) not tested on a device in this round — CSP allowances were
  derived from the code paths, and the Preview is the place to verify.
  Independent tester verdict still owed before any promotion.
- Sample data remains frozen at Nov 25, 2026 by design; "Today's Buy
  Signals" is the feature name and is now qualified by the sample-date
  labelling around it.
- Touch/overflow verified by CSS rules + build, not by a device/browser
  layout pass in this round.

## Recommendation

Independent tester pass on the Preview (phone 390px + desktop, Genie Talk
voice under CSP, paper buy/sell, signals/backtest spot-checks vs production),
then Rakesh's separate promotion approval. Do not promote on this report alone.

---

## Re-UAT fix round (Dec 22, 2026, later) — per-card stale badge / age / headings / recompute / spacing

Preview only. **No promotion, no merge to main.** Production untouched.
Low burn: one Preview deployment from the code push; this report update is a
`[skip ci]` docs commit so it does not trigger a second Preview build.

- Branch: `investeasy-audit-fix-20261222`
- Code commit: `7d2da0560d664aa8f6ceb28226e875e16adddd51`
  (on top of `84599f2` coherent zones + `e828546` Genie today scrub)
- Preview: https://investeasy-1osfai8ay-rtumma756.vercel.app
  (deployment `dpl_DcrEcTPrt3di1mbrNDbvHc7EL5XQ`, target: null = Preview,
  git-triggered by the branch push, serving 200)
- Production https://investeasy-sigma.vercel.app untouched (verified:
  older title, zero `stale-badge` / "27 days old" / "Top 20 Sample Screen")

### Fixes

1. **Per-card stale badge**: new `StaleBadge` (`app/page.tsx`, 39 uses) on
   every figure-bearing card/row — Home regime/paper/signals cards, each
   signal card, each stock row (Top 20 + Top 500 + Supply zones), each
   Power-Chain card, backtest loss-limit/price-path/carousel cards + each
   strategy row, paper buy/GTT/basket/replay cards + position rows,
   portfolio allocation/console cards + holding rows, calendar ANT card +
   event rows, journal rows, each robo sleeve row, supply config/how-built
   cards, rule-builder card, and buy/GTT/rule modals. Text e.g.
   "Stale sample · Nov 25, 2026 · 27 days old · frozen, not live"
   (compact row variant drops the tail).
2. **Computed age**: `lib/sample-age.ts` — age computed from Nov 25, 2026
   to the viewer's current calendar date (27 days on Dec 22, 2026), never
   hardcoded (test asserts the literal is absent from the page). Shown in
   topbar, sidebar foot, home banner, footer, every badge, Genie answers/
   snapshot/tool output. Badge refreshes after mount so a static page
   served days later corrects the build-date age. Wording: figures frozen
   at that date, not live quotes.
3. **Section headings/labels**: nav + headings scrubbed — "Top 20 Sample
   Screen", "Top 500 Sample Ranking (not a buy list, never advice)",
   "Supply & Demand (Sample)", "Power-Chain — sample chains (paper-only,
   never advice)", "Backtesting … historical sample", "Paper Trading —
   valued at stale sample prices", "Portfolio (sample-priced, never
   advice)", "Sample Calendar / bundled sample events", "Robo Illustration
   (Not Advice) — hypothetical sample allocation (not a recommendation)";
   robo column "Sample tilt" → "Illustrated sample % (not advice)" and
   engine robo reasons reworded to hypothetical-illustration text (numbers
   unchanged); "live supply example"/"Live chain state" → sample wording;
   Genie: "Top signals" → "Highest-scored sample setups (stale, never
   advice)", robo tilt → hypothetical illustration, "now" prices → stale
   sample prices, calendar "Upcoming" → bundled sample items, snapshot +
   `getMarketSnapshot` tool text/output carry stale age + `frozenNotLive`/
   `neverAdvice` (also fixed tool symbol hint NSE→US/CA sample). User-input
   keywords (today/buy signal/robo mode) kept for matching only.
4. **Recompute wording**: button "Recompute from Nov 25 sample"; toast
   "Recomputed from the bundled Nov 25, 2026 sample only — no fresh or
   live data was fetched"; section note + rule-builder/modal/Genie copy
   state recompute re-runs rules on the bundled sample only, never a
   fresh/live fetch.
5. **Spacing**: `.stale-badge` wraps (`white-space: normal`,
   `overflow-wrap: anywhere`, `max-width: 100%`), clear margins, compact
   row variant capped in tables on mobile; topbar stale text flexes/wraps
   and controls wrap below it at phone width; card headings wrap. Existing
   `overflow-x: clip` guard + 44px touch targets unchanged (test-guarded).
   Layout verified by CSS rules/tests + build in this round — a 390px
   browser pass is part of re-UAT (below), not claimed here.

Logic: scoring/signal/backtest/paper logic unchanged — `lib/engine.ts`
diff is robo reason display text only, `lib/data.ts` diff is label text
only. Security headers/CSP/CSRF/body caps untouched.

### Evidence

- `npm test` — 19/19 pass (10 audit + 4 signals + 5 new
  `tests/stale-badge-20261222.test.mjs`: age computation incl. Dec 22 = 27
  days, badge coverage count, heading/Genie scrub, recompute wording,
  badge-spacing/overflow/44px CSS guards).
- `npx tsc --noEmit` clean; `npm run build` clean (Next 16.4.6, `/` static).
- Local server + Preview minimal probes: `/` 200; CSP + nosniff +
  X-Frame-Options DENY + Referrer/Permissions/COOP/CORP/HSTS present, no
  `X-Powered-By`; HTML contains Beta, Paper-only, "Stale sample",
  "27 days old", "never advice", "Top 20 Sample Screen", stale-badge
  markup. Same-origin Genie token/TTS not exercised on Preview (quota).
- Production probe: older title, no new labels — untouched.

### Residuals / not claimed

- Real-phone/mic Genie Talk, 390px visual layout, and desktop layout not
  browser-verified in this builder round — re-UAT/tester to confirm.
- CSP `'unsafe-inline'` residual and Genie-API rate-limit residual from
  the audit round unchanged.
- Static HTML carries build-date age until hydration refreshes badges;
  topbar/banner text is `suppressHydrationWarning` and corrects on
  re-render — verify age after a hard reload in re-UAT.
- Independent tester verdict still owed; this report does not claim
  promotion-ready.

### Re-UAT checks (browser)

1. Preview URL above at 390px + desktop: no horizontal overflow/clipping,
   badges wrap without crowding headings/buttons, 44px targets intact.
2. Every view: each stock/signal/strategy/robo card and table row shows
   its own "Stale sample · Nov 25, 2026 · N days old" badge; topbar shows
   computed age + frozen/not-live + never advice; Beta/Paper-only visible.
3. Headings/nav: no "Today's Buy"/"Top 20 Buy"/"New today"/live-today
   wording; robo reads as hypothetical illustration, not a recommendation.
4. Sample Signals → "Recompute from Nov 25 sample": toast + note say
   bundled sample only, no fresh/live fetch; signals still non-zero.
5. Genie Talk/text: ask "what should I buy today", "robo allocation",
   "how fresh is the data" — answers state stale sample + age, never advice.
6. Paper buy/sell + GTT modal show stale badge; production URL unchanged.

---

## Reconcile onto main — Dec 22, 2026 (Preview only, no promotion, main not merged)

Rakesh approved Dec 22, 2026 12:18 p.m. EST: reconcile audit fixes onto
current main. Branch `investeasy-reconcile-main-20261222`, true merge
commit `024dbca` (parents: origin/main `55f3000` + audit `9567b43`,
code `7d2da05`). Preview:
https://investeasy-50jd43840-rtumma756.vercel.app
(deployment `dpl_9hWHV4Lj4qbLU46cfCDvATJh1TJ2`, target: null = Preview,
READY). Production https://investeasy-sigma.vercel.app untouched (still
audit `7d2da05` deployment). Main NOT merged/pushed; no force-push.

### Conflicts resolved (6)

- `.gitignore` — union (`tsconfig.tsbuildinfo` + `*.tsbuildinfo`).
- `app/layout.tsx` — merged metadata: Beta + US & Canada + stale
  Nov 25, 2026 sample + never advice/paper-only.
- `app/globals.css` — union: Dec 6 landing CSS + audit overflow guard,
  44px touch targets, stale-badge styles.
- `lib/data.ts` — **main kept**: `deriveZones` (zones from each stock's
  own daily bars + BOS gate, Dec 4–5, QUALITY-BAR-guarded). The audit
  branch's inline zone geometry (demand 162/mid 207/supply 131, 40
  setups) fixed the same 0/0 signals bug on the stale base and is
  superseded; both cannot coexist. Reconciled: zones demand 165/mid
  69/supply 266, **19 sample setups**, stop<entry<target, R:R 2.5.
  `lib/data.ts` is byte-identical to main — seeded fields unchanged
  vs main. **Decision flagged for parent/tester:** signals drop
  40 → 19 vs current audit production if promoted; 19 is the
  QUALITY-BAR proven-good BOS-confirmed count.
- `lib/engine.ts` — wording merge only (sample/stale/never-advice +
  BOS/R:R comment, robo illustration reasons, Power-Chain "live
  signal" → "Nov 25 sample signal"); logic identical to main.
- `app/page.tsx` — main landing at `/` kept and scrubbed (Beta,
  stale-sample banner + badge, Top 20 Sample Screen, sample setups,
  sample FX, no today/buy/live wording); audit app changes ported
  into `components/InvestEasyApp.tsx` (`/app`): 43 stale badges
  (9 compact row badges), scrubbed nav/headings, recompute wording,
  stock-detail view (main-only) also labelled/badged. `StaleBadge`
  extracted to `components/StaleBadge.tsx`, shared by `/` and `/app`,
  age computed from Nov 25, 2026 (27 days on Dec 22, never hardcoded).

Auto-merged intact: security headers/CSP all routes (microphone=(self),
worker blob, Gemini https/wss), X-Powered-By off, CSRF 403 + JSON/body
caps 415/413 on Genie APIs, Genie stale-sample/never-advice answers
(frozenNotLive/neverAdvice/recomputeFetchesFreshData flags), Genie
gemini-4-live wiring. Preserved from main: W6 hero landing `/`, app
`/app`, QUALITY-BAR + regression suites (smoke/zones/render-audit/
ui-probe labels updated to scrubbed wording), shared
`@shared/investing` engine, S&D search all 500 + stock detail.

Reconcile-caused fixes: audit tests adapted to new structure
(`tests/alias-loader.mjs` so `node --test` resolves `@shared/investing`;
signals test now runs the real engine and asserts 19/BOS/R:R);
bare `as of {DATA_AS_OF}` spacing guard; 44px carousel dots wrap at
390px (render-audit catch).

### Evidence (local + Preview, minimal probes)

- `npm test` 19/19; `bash tests/zones.sh` GREEN (19 signals, BOS,
  no overlap, Power-Chain figures match); `npx tsc --noEmit` clean;
  `npm run build` clean (`/` + `/app` static, Genie APIs dynamic).
- Local smoke 25/25; Preview smoke 25/25 (`/` + `/app` 200, 19 sample
  setups, stale labels). Headers on `/` and `/app`: CSP + Permissions-
  Policy microphone=(self) present, no X-Powered-By.
- Local API guards: cross-site Origin 403 (tts + token), text/plain
  415, oversized body 413. Same-origin Genie token/TTS not exercised
  on Preview (free-tier quota).
- UI probe GREEN; render audit GREEN at 390px and 1280px (all views,
  stock detail XOM/BA, no overflow/sticking, no page errors).

### Residuals / not claimed

- Signals 40 → 19 decision above (parent/tester to confirm before any
  promotion). Seeded rsi/trend/beta differ from audit production
  (main's values kept, byte-identical to main).
- Real-phone/mic Genie Talk not verified; CSP `'unsafe-inline'` and
  Genie-API rate-limit residuals unchanged; static HTML age corrects
  on hydration.
- Independent tester next, then parent UAT. No promotion, main merge
  separate approval.

---

## Reconcile re-UAT fix — landing deep links (Dec 22, 2026, Preview only)

Parent UAT findings on the reconcile Preview: landing view-specific CTAs
still pointed at plain `/app` (Home), and the hero ranking card could be
read as signal setups. Branch `investeasy-reconcile-main-20261222`,
commit `58b8eaa` (on top of hash deep links `36ef41f` + malformed-hash
guard `fe33480`). Preview:
https://investeasy-iubj50uic-rtumma756.vercel.app
(deployment `dpl_GAbMhHTbGFdgrTAjh5xkedNJcxcR`, target: null = Preview,
READY). Production untouched; main NOT merged; no promotion.

### Fixes (`app/page.tsx` only)

- "See all sample signals (Nov 25)" → `/app#signals`.
- Step cards: Top 20 Sample Screen → `/app#top20`, Sample Signals
  (Nov 25) → `/app#signals`, Paper trading → `/app#paper`.
- Closing CTA (heading "See the Nov 25 sample signals.") → relabelled
  "See sample signals (Nov 25) →", href `/app#signals`. Other landing
  CTAs checked: nav "Open app", hero "Launch app", footer "Open app"
  are generic and stay plain `/app` (Home intended); feature cards and
  cross-app cards carry no view-specific app link.
- Ranking card clarified: heading "Top of the sample ranking — ranking
  leaders" + "Ranking leaders — not necessarily signal setups. The 19
  sample setups are listed separately in Sample Signals." (count
  computed, not hardcoded). CSCO/CMG/UDR are ranking leaders; actual
  top signals are CVNA/KEY/PNW. 19 stale Nov 25 / computed-age
  (27 days on Dec 22) labels, Beta, paper-only, never-advice kept.

Hash routes verified in code: `lib/hash-route.ts` `HASH_VIEWS` =
home/top20/top500/signals/supply/chain/backtest/paper/portfolio/
calendar/journal/robo/learn (+ `#stock/SYM`); app mount-parse +
`hashchange` restore, nav `pushState`, invalid/malformed hash →
Home corrected in place.

### Evidence

- `npm test` 24/24 (2 new in `tests/hash-route-20261222.test.mjs`:
  landing hrefs per label, no view-specific label on plain `/app`,
  every landing hash is a known view, generic CTAs stay `/app`,
  ranking-leaders label + stale/Beta/paper/not-advice, age not
  hardcoded). `npx tsc --noEmit` clean; `npm run build` clean
  (`/` + `/app` static).
- Local runtime probe (headless Chromium vs `next start`, 22/22):
  landing hrefs + label + 19/27-days/Beta/never-advice; click
  "See all sample signals" → `/app#signals` with Signals view active
  (CVNA/KEY/PNW shown); Back → landing, Forward → Signals; reload on
  `#signals` restores Signals; fresh loads `#top20`/`#paper`/
  `#signals` open their views; in-app nav pushes `#paper`, Back
  returns to `#top20` view; malformed `#stock/%` → Home `#home`;
  no page errors.
- Preview minimal probes: `GET /` 200, `GET /app#signals` 200;
  landing HTML carries `/app#signals` ×3, `/app#top20`, `/app#paper`,
  the ranking-leaders label, "27 days old". (Hash is client-side;
  view restore proven locally above, not re-probed on Preview.)

### Residuals / not claimed

- 19 vs 40 signals decision unchanged (19 = QUALITY-BAR BOS-confirmed
  count; parent/tester to confirm before any promotion).
- Real-phone layout/mic Genie Talk not verified in this round;
  CSP `'unsafe-inline'` + Genie-API rate-limit residuals unchanged.
- Independent tester / parent re-UAT next. No promotion, main merge
  separate approval.

---

## Re-UAT nav fix — anchor scroll / Back dead / sister link (Dec 22, 2026, Preview only)

Parent re-UAT defects on Preview `investeasy-3uivr2z45` (tester
PROMOTION-READY conditional). Branch `investeasy-reconcile-main-20261222`,
code commit `e3691e5`. Preview:
https://investeasy-a1epnt5cx-rtumma756.vercel.app
(deployment `dpl_GuFHZaJno43RbXTAgxjqjWanadDx`, target: null = Preview,
git-triggered by the branch push — the one Preview for this round).
Production untouched; main NOT merged; no promotion. This report update
is a `[skip ci]` docs commit (no second Preview build).

### Root causes (reproduced locally, headless Chromium vs `next start`)

1. **Anchor scroll** — landing `#features`/`#how-it-works`/`#free` jumps
   parked the section heading at viewport top 0, underneath the 61px
   sticky landing nav (no `scroll-padding-top` anywhere). In-app, a view
   change kept the previous view's scroll position (deep Top 500 scroll
   2500px carried into Signals), so the new view opened mid-page.
2. **Back dead** — `setView` pushed a history entry on every nav click,
   including clicking the already-active view (and Home from plain
   `/app`), so one Back press stayed on the same view. Stock detail's
   in-app Back pushed a fresh entry, so browser Back looped back into
   the stock. Browser auto scroll-restoration also overrode the view
   reset on Back/Forward (landed at scrollY 2351 mid-page).
3. **Sister link** — all 8 sister-app links (IndiaInvest ×5, Strategy
   Lab/Pilotfolio ×3; 2 landing + 6 in-app) used `target="_blank"`,
   whose popup is blocked/dead in in-app webviews and shows no change
   in the current tab. Both destinations verified live (200) — the
   links, not the sister apps, were the defect.

### Fixes

- `app/globals.css`: `html { scroll-padding-top: 76px }` — anchor
  targets clear the sticky bar.
- `components/InvestEasyApp.tsx`: `setView` canonicalises in place
  (`replaceState`) instead of pushing when the target view is already
  showing (incl. plain `/app` == Home); view change and hash restore
  (Back/Forward/reload) scroll to the heading with
  `behavior:"instant"` (Bootstrap smooth-scroll otherwise animates the
  reset ~1s); `history.scrollRestoration="manual"` while the app is
  mounted, restored to `"auto"` on unmount so landing anchor/Back
  behaviour is unchanged; stock-detail Back consumes its history entry
  (`history.back()`) when opened in-app, falls back to
  `setView(detailFrom)` for deep-linked stock views.
- `app/page.tsx` + `components/InvestEasyApp.tsx`: sister links navigate
  same-tab (no `target="_blank"`); browser Back returns here.
- Labels/logic untouched: Beta/paper-only/stale Nov 25 2026 sample
  (computed age)/never advice, 19 BOS-confirmed sample setups, Genie
  Talk-only, CSP/CSRF/body-cap guards unchanged.

### Evidence

- `npm test` 30/30 (24 prior + 6 new `tests/nav-fixes-20261222.test.mjs`:
  scroll-padding ≥ sticky height, every landing anchor id exists,
  scroll-to-top + scroll-restoration wiring, duplicate-push guard,
  stock Back history consumption, sister links same-tab with all 8
  destinations intact, every NAV id / `setView` target / landing hash
  resolves to a valid view). `npx tsc --noEmit` clean; `npm run build`
  clean (`/` + `/app` static); `bash tests/zones.sh` GREEN.
- Runtime probe `tests/nav-regression-probe.cjs` 16/16 vs local
  production server (1280px): anchor headings land at 76px (nav bottom
  61px); deep-scroll view change → scrollY 0; active-nav click then one
  Back → previous view at top, Forward restores; stock in-app Back →
  Top 20, browser Back does not reopen the stock; landing CTA →
  Signals → Paper → Back → Signals → Back → landing → Forward →
  Signals; sister link same-tab (destination intercepted locally) and
  Back returns. Phone 390px spot-check: hero anchor heading 76px,
  mobile-nav view change scrollY 0 with active item visible in strip,
  Back restores at top. No page errors.
- Preview minimal probes: `GET /` 200, `GET /app` 200; CSP +
  Permissions-Policy microphone=(self) + nosniff + X-Frame-Options
  DENY present, no X-Powered-By; landing HTML carries Beta/Paper-only/
  never-advice/"27 days old"/sample-setups labels, IndiaInvest link,
  zero `target="_blank"`. (Nav behaviour proven locally above; hash is
  client-side, not re-probed on Preview — low burn.)

### Residuals / not claimed

- Same-tab sister navigation is a deliberate behaviour change (was new
  tab): Back returns to InvestEasy; a user who wanted a second tab can
  long-press/right-click. Flagged for parent/tester confirmation.
- Back/Forward in-app now lands at the view heading, not the previous
  scroll position (predictable over restoration, per the defect).
- Real-phone/mic Genie Talk not verified this round; CSP
  `'unsafe-inline'` + Genie-API rate-limit residuals unchanged; 19 vs
  40 signals decision unchanged.
- Independent tester / parent re-UAT next. No promotion, main merge
  separate approval.

---

## Re-UAT logo scroll-top fix — brand home navigation (Dec 22, 2026, Preview only)

Parent re-UAT defect on Preview `investeasy-a1epnt5cx`: from landing
`/#free`, clicking the InvestEasy logo changed the URL to `/` but the
viewport stayed on the Free section instead of the hero; Back restored
`/#free`. Rakesh approved process/build/test locally Dec 22, 2026
1:18 p.m. EST. Branch `investeasy-reconcile-main-20261222`, code commit
`bed7a47`. Preview:
https://investeasy-kvh06pj6r-rtumma756.vercel.app
(deployment `dpl_8C1ffFsjFoV97pSkksB9bmgBcTuE`, target: null = Preview,
READY, git-triggered by the branch push — the one code Preview for this
round). Production https://investeasy-sigma.vercel.app untouched
(probed: no landing-brand / brand-home markup). Main NOT merged; no
promotion. This report update is a `[skip ci]` docs commit.

### Root cause + app brand located

Landing brand was a plain `<Link href="/">` with no scroll handler:
same-page navigation removed the hash without scrolling. The app
brand was not a control at all — sidebar `.sidebar-brand` div and
mobile topbar `<strong>` text, neither clickable.

### Fix — shared handler (`lib/brand-home.ts`)

- `handleBrandHomeClick(event, homePath, onHome?)` shared by both
  surfaces. Landing (`components/BrandHomeLink.tsx`, still
  `href="/"`, label "InvestEasy", `aria-label="InvestEasy home"`):
  when already on `/`, push the bare `/` as a new history entry only
  when a hash/query is being cleared or the page is scrolled (so Back
  restores the section/position, exactly as the plain Link behaved),
  then scroll to the top instantly. Already bare at the top: no
  duplicate entry (Back does not look dead). Modified clicks
  (cmd/ctrl/shift/alt/middle) and other paths keep default navigation.
- App: sidebar + mobile topbar brands are now home buttons
  (`aria-label="InvestEasy home"`, 44px touch target, button chrome
  reset in `app/globals.css`) routed through the same handler into
  `setView("home")` — from another view it pushes `#home` (Back
  returns to that view at its heading), already home it canonicalises
  in place and scrolls to the top, no duplicate entry.
- Untouched: landing anchors (`#features`/`#how-it-works`/`#free` +
  scroll-padding), hash deep links (`/app#signals`/`#top20`/`#paper`,
  `#stock/SYM`), sister links same-tab (zero `target="_blank"`),
  labels/logic — Beta/paper-only/stale Nov 25, 2026 sample (computed
  age, 27 days on Dec 22)/never advice, 19 sample setups, Genie
  Talk-only, CSP/CSRF/body-cap guards.

### Evidence

- `npm test` 37/37 (30 prior + 7 new
  `tests/brand-home-20261222.test.mjs`: `/#free` logo pushes `/` +
  instant scroll-top, scrolled-no-hash, bare-at-top no duplicate,
  modified-click/other-path default, app onHome routing, landing+app
  wiring + 44px, anchors/deep-links/sister/labels intact).
  `npx tsc --noEmit` clean; `npm run build` clean (`/` + `/app`
  static); `bash tests/zones.sh` GREEN (19 setups).
- Runtime probe `tests/nav-regression-probe.cjs` 28/28 vs local
  production server (1280px + phone 390px, no page errors): all 16
  prior nav checks still pass; landing Free anchor settled
  (scrollY 1554) → logo → `/` scrollY 0 hero visible → Back →
  `/#free` scrollY 1554, Free heading top 101px (exact restoration;
  smooth-scroll animation settles ~1.6s) → Forward → hero top;
  logo at top adds no duplicate (Back still reaches `#free`); app
  brand Signals deep-scroll → `#home` top → Back → Signals top →
  Forward → Home deep-scroll → brand → top, no duplicate (Back
  reaches Signals); phone landing logo from `/#free` → hero top,
  Back → `#free`; phone app brand from `#paper` → `#home` top.
  Probe note: a same-document `goto('/#free')` entry saves a
  mid-animation scroll position in headless Chromium, so the desktop
  check uses the human Free-anchor path from the defect; the phone
  check keeps the deep-link load.
- Preview minimal probes: `GET /` 200, `GET /app` 200; CSP +
  Permissions-Policy microphone=(self) + nosniff + X-Frame-Options
  DENY present, no X-Powered-By; landing HTML carries
  `aria-label="InvestEasy home"` + landing-brand, Beta/Paper-only/
  never-advice/"27 days old"/sample-setups labels, IndiaInvest link,
  zero `target="_blank"`; app HTML carries both brand buttons
  (sidebar + mobile). Logo/Back behaviour proven locally above, not
  re-probed on Preview (low burn). Same-origin Genie token/TTS not
  exercised (free-tier quota).

### Residuals / not claimed

- Back/Forward scroll restoration on the landing animates (Bootstrap
  smooth scroll, pre-existing) — it settles on the exact section, but
  takes ~1–1.6s from a deep section; the logo scroll-to-top itself
  is instant.
- App brand goes to app Home (`#home`), not the landing page —
  matching the in-app Home nav; flagged for parent/tester confirmation.
- Real-phone/mic Genie Talk not verified this round; CSP
  `'unsafe-inline'` + Genie-API rate-limit residuals unchanged; 19 vs
  40 signals decision unchanged.
- Independent tester / parent re-UAT next (logo from `/#free`, Back,
  app brand desktop + phone). No promotion, main merge separate
  approval. Paper-only, never advice.
