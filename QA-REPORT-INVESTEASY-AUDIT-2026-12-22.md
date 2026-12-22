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
