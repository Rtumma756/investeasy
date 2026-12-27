import { createHash } from "node:crypto";

/**
 * Free in-app rate limiting for the spend/abuse API routes
 * (POST /api/genie-live-token, POST /api/genie-tts) — Dec 26, 2026 remaining-audit round,
 * ported from Legal Help (Dec 25) — these Genie spend routes had the
 * same-origin/body-cap guard but no rate limiter.
 *
 * Zero dependencies, zero cost, no external service: a sliding-window
 * counter held in this server process's memory.
 *
 * Honest limits of this design (stated, not hidden):
 * - Per-instance only. On Vercel each warm function instance keeps its
 *   own counters, and a cold start resets them, so the effective cap
 *   is "limit x warm instances", not a hard global quota. It is an
 *   abuse brake against hammering / retry storms draining the free
 *   Gemini tier, NOT a billing guarantee. A hard distributed cap
 *   would need a shared store (paid or another account) — out of
 *   scope under the always-free rule.
 * - Client identity is the platform-set IP header (x-real-ip on
 *   Vercel, else first x-forwarded-for entry). Off-platform those
 *   headers can be spoofed, which is why each route ALSO has a
 *   per-instance global cap as a backstop. Raw IPs are never stored
 *   or logged — only a truncated SHA-256 hash is kept as the key.
 * - Attempts are counted once a request is well-formed and same-site
 *   (after the CSRF/body-cap guard and input validation), before the
 *   upstream call — so upstream failures still consume quota and a
 *   retry storm throttles itself. Cross-site (403), oversized (413)
 *   and invalid (400) requests are refused before counting and do
 *   not burn a legitimate caller's quota.
 *
 * Over-limit callers get an honest 429 { error: "rate_limited",
 * reason: "too_many_requests", retryAfterSeconds } with Retry-After
 * and X-RateLimit-* headers — distinct from the upstream free-tier
 * 429 (reason: "free_tier_unavailable") so the two are never confused.
 * The Genie client already maps any token-route 429 to its plain
 * "rate-limited" fallback note and TTS 429 to "cloud voice
 * unavailable, reply stays as text" — no silent failure.
 *
 * Limits (generous for a human, tight for a script):
 * - Token mint: 10/min and 60/hour per IP; 300/hour per instance.
 *   A Talk session mints 1 token (+1 fallback-model retry, +reconnects).
 * - TTS: 30/min and 300/hour per IP; 1000/hour per instance.
 *   Cloud TTS only fires when the device has no native voice, once
 *   per spoken reply.
 * Each limit can be overridden by env (positive integer) — used by
 * the local integration test to prove the 429 path with 3 requests
 * instead of 11; unset in production, defaults apply.
 */

export interface RateWindow {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Which cap decided: the caller's own, or the instance backstop. */
  scope: "ip" | "global";
  /** Limit of the tightest window that applies to this caller. */
  limit: number;
  /** Remaining allowance in that window after this attempt. */
  remaining: number;
  /** Seconds until the oldest counted attempt leaves that window. */
  retryAfterSeconds: number;
  /** Epoch ms when that window's oldest counted attempt expires. */
  resetAtMs: number;
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
/** Bound memory: at most this many caller keys are tracked at once. */
const MAX_TRACKED_KEYS = 10_000;

function envLimit(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, 100_000);
}

/** Sliding-window limiter: per-caller windows + a global backstop. */
export class RouteRateLimiter {
  private readonly perIp: RateWindow[];
  private readonly global: RateWindow[];
  private readonly maxWindowMs: number;
  private readonly hits = new Map<string, number[]>();
  private globalHits: number[] = [];

  constructor(perIp: RateWindow[], global: RateWindow[]) {
    this.perIp = perIp;
    this.global = global;
    this.maxWindowMs = Math.max(
      ...[...perIp, ...global].map((w) => w.windowMs),
    );
  }

  private prune(timestamps: number[], now: number): number[] {
    const cutoff = now - this.maxWindowMs;
    let i = 0;
    while (i < timestamps.length && timestamps[i] <= cutoff) i++;
    return i === 0 ? timestamps : timestamps.slice(i);
  }

  /**
   * Evaluate windows against a timestamp list. Returns the tightest
   * window's verdict; `blocked` is true when any window is full.
   * Retry-after is when enough old attempts expire to free a slot.
   */
  private evaluate(
    windows: RateWindow[],
    timestamps: number[],
    now: number,
  ): { blocked: boolean; limit: number; remaining: number; retryAfterSeconds: number; resetAtMs: number } {
    let tightest: { limit: number; remaining: number; resetAtMs: number } | null = null;
    let blockedRetryMs = 0;
    let blockedLimit = 0;
    let blockedReset = now;
    for (const w of windows) {
      const inWindow = timestamps.filter((t) => t > now - w.windowMs);
      const remaining = Math.max(0, w.limit - inWindow.length);
      const resetAtMs = inWindow.length ? inWindow[0] + w.windowMs : now + w.windowMs;
      if (!tightest || remaining < tightest.remaining) {
        tightest = { limit: w.limit, remaining, resetAtMs };
      }
      if (inWindow.length >= w.limit) {
        // Slot frees when the (count - limit + 1)-th oldest expires.
        const freeing = inWindow[inWindow.length - w.limit] + w.windowMs;
        if (freeing - now > blockedRetryMs) {
          blockedRetryMs = freeing - now;
          blockedLimit = w.limit;
          blockedReset = freeing;
        }
      }
    }
    if (blockedRetryMs > 0) {
      return {
        blocked: true,
        limit: blockedLimit,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(blockedRetryMs / 1000)),
        resetAtMs: blockedReset,
      };
    }
    return {
      blocked: false,
      limit: tightest?.limit ?? 0,
      remaining: tightest?.remaining ?? 0,
      retryAfterSeconds: 0,
      resetAtMs: tightest?.resetAtMs ?? now,
    };
  }

  /**
   * Count one attempt for `key` at `now` (epoch ms). Recorded only
   * when allowed, so a blocked caller cannot extend their own lockout
   * by continuing to hammer.
   */
  attempt(key: string, now: number = Date.now()): RateLimitResult {
    this.globalHits = this.prune(this.globalHits, now);
    let callerHits = this.prune(this.hits.get(key) ?? [], now);

    const ipVerdict = this.evaluate(this.perIp, callerHits, now);
    if (ipVerdict.blocked) {
      this.store(key, callerHits);
      return { allowed: false, scope: "ip", ...ipVerdict };
    }
    const globalVerdict = this.evaluate(this.global, this.globalHits, now);
    if (globalVerdict.blocked) {
      this.store(key, callerHits);
      return { allowed: false, scope: "global", ...globalVerdict };
    }

    callerHits = [...callerHits, now];
    this.globalHits = [...this.globalHits, now];
    this.store(key, callerHits);
    // Report the tighter of the two allowances after this attempt.
    const afterIp = this.evaluate(this.perIp, callerHits, now);
    const afterGlobal = this.evaluate(this.global, this.globalHits, now);
    const tightest = afterIp.remaining <= afterGlobal.remaining ? afterIp : afterGlobal;
    return {
      allowed: true,
      scope: afterIp.remaining <= afterGlobal.remaining ? "ip" : "global",
      limit: tightest.limit,
      remaining: tightest.remaining,
      retryAfterSeconds: 0,
      resetAtMs: tightest.resetAtMs,
    };
  }

  private store(key: string, timestamps: number[]): void {
    // Refresh insertion order so eviction drops the stalest callers.
    this.hits.delete(key);
    if (timestamps.length) this.hits.set(key, timestamps);
    while (this.hits.size > MAX_TRACKED_KEYS) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }
}

/**
 * Caller key from platform IP headers, hashed — raw IPs are never
 * stored or logged. x-real-ip first (Vercel sets it to the client
 * IP), then the first x-forwarded-for entry. No header at all (local
 * / non-browser) shares one "unknown" bucket, still capped.
 */
export function clientKey(req: Request): string {
  const realIp = req.headers.get("x-real-ip")?.trim();
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = realIp || forwarded || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

/** Response headers describing the caller's allowance. */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAtMs / 1000)),
  };
  if (!result.allowed) headers["Retry-After"] = String(result.retryAfterSeconds);
  return headers;
}

// One limiter per spend route, shared across requests in this process.
export const tokenRateLimiter = new RouteRateLimiter(
  [
    { limit: envLimit("RATE_LIMIT_TOKEN_PER_MINUTE", 10), windowMs: MINUTE },
    { limit: envLimit("RATE_LIMIT_TOKEN_PER_HOUR", 60), windowMs: HOUR },
  ],
  [{ limit: envLimit("RATE_LIMIT_TOKEN_GLOBAL_PER_HOUR", 300), windowMs: HOUR }],
);

export const ttsRateLimiter = new RouteRateLimiter(
  [
    { limit: envLimit("RATE_LIMIT_TTS_PER_MINUTE", 30), windowMs: MINUTE },
    { limit: envLimit("RATE_LIMIT_TTS_PER_HOUR", 300), windowMs: HOUR },
  ],
  [{ limit: envLimit("RATE_LIMIT_TTS_GLOBAL_PER_HOUR", 1000), windowMs: HOUR }],
);
