/**
 * Shared guard for the mutating Genie API routes
 * (POST /api/genie-live-token, POST /api/genie-tts).
 *
 * Both routes spend free-tier Gemini quota (minting a Live token /
 * synthesising speech), so a cross-site page must not be able to drive
 * them from a visitor's browser (CSRF / quota burn), and a request body
 * must not be unbounded. There are no auth cookies in this app, so the
 * defence is: same-origin only + JSON only + a hard body-size cap.
 *
 * Same-origin rule: an `Origin` header, when present, must match the
 * `Host` header; `Sec-Fetch-Site: cross-site`/`same-site` is refused
 * outright; a `Referer`, when it is the only origin signal, must also
 * match the host. Requests with no origin signal at all (curl, server
 * tests) are allowed — a browser always sends Origin on a POST fetch,
 * so the browser CSRF vector is closed either way.
 *
 * JSON-only: requiring `application/json` forces a CORS preflight for
 * any cross-origin caller, which this app never answers.
 *
 * Body cap: enforced while streaming, so an oversized body is refused
 * (413) without being buffered whole.
 */

export interface GuardRejection {
  status: number;
  error: string;
  reason: string;
}

export type GuardedBody =
  | { ok: true; text: string }
  | { ok: false; rejection: GuardRejection };

function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/** Returns a rejection when the request is not same-origin, else null. */
export function crossSiteRejection(req: Request): GuardRejection | null {
  const reject: GuardRejection = {
    status: 403,
    error: "forbidden",
    reason: "cross_site_request",
  };
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site" || fetchSite === "same-site") return reject;

  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (origin) {
    // "null" is sent for sandboxed/opaque origins — never same-origin here.
    if (!host || hostOf(origin) !== host) return reject;
    return null;
  }
  const referer = req.headers.get("referer");
  if (referer && (!host || hostOf(referer) !== host)) return reject;
  return null;
}

/**
 * Validate origin + content type, then read the body with a hard cap.
 * On success returns the raw body text for the caller to JSON.parse.
 */
export async function readGuardedJsonBody(
  req: Request,
  maxBytes: number,
): Promise<GuardedBody> {
  const crossSite = crossSiteRejection(req);
  if (crossSite) return { ok: false, rejection: crossSite };

  const contentType = req.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(contentType.trim())) {
    return {
      ok: false,
      rejection: {
        status: 415,
        error: "unsupported_media_type",
        reason: "json_required",
      },
    };
  }

  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return {
      ok: false,
      rejection: { status: 413, error: "payload_too_large", reason: "body_too_large" },
    };
  }

  if (!req.body) return { ok: true, text: "" };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return {
        ok: false,
        rejection: { status: 413, error: "payload_too_large", reason: "body_too_large" },
      };
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}
