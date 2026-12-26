import type { NextConfig } from "next";

/**
 * Security headers for every route (Dec 22, 2026 audit).
 *
 * CSP notes — what the app actually needs, checked before writing this:
 * - Next.js App Router emits inline bootstrap/flight scripts and the
 *   theme script in app/layout.tsx is inline, and components use inline
 *   style props, so script-src/style-src keep 'unsafe-inline'. A nonce
 *   CSP would force dynamic rendering on every page (more Vercel CPU);
 *   the page is statically prerendered, so that trade is not taken.
 *   Residual: 'unsafe-inline' scripts (recorded in the QA report).
 * - Genie Live voice: the @google/genai SDK opens a WebSocket to
 *   generativelanguage.googleapis.com, and the mic capture AudioWorklet
 *   is loaded from a blob: URL (lib/genie-live.ts) — hence the wss/https
 *   connect-src entries and worker-src blob:.
 * - The supply/demand config export downloads a blob: JSON file.
 * - No external fonts, images, frames or form posts anywhere.
 * - Permissions-Policy keeps microphone=(self) — Genie Talk needs it —
 *   and denies camera/geolocation/payment/usb, which nothing uses.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob: data:",
  "connect-src 'self' https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), display-capture=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    // Preview/production data isolation: bake Vercel's injected
    // VERCEL_ENV into the client so storage keys are namespaced per
    // environment (lib/data-env.mjs). Empty outside Vercel = ambiguous
    // production build = storage fail-closed.
    NEXT_PUBLIC_DATA_ENV: process.env.VERCEL_ENV ?? "",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Token/TTS responses must never be cached by a shared cache.
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default nextConfig;
