/** Stale-sample age helpers (Dec 22, 2026 UAT fix round).
 * The bundled sample is frozen at Nov 25, 2026. Age is always computed
 * from that date to the current calendar date — never hardcoded — so
 * badges/banners stay truthful as time passes. Display only; no
 * scoring/signal/paper logic reads these values. */

export const SAMPLE_DATE_ISO = "2026-11-25";
export const SAMPLE_DATE_LABEL = "Nov 25, 2026";

/** Whole calendar days from the sample date to `now` (local calendar
 * date of `now`, so the count flips at the viewer's midnight).
 * Negative only if the viewer's clock is before the sample date. */
export function sampleAgeDays(now: Date = new Date()): number {
  const [y, m, d] = SAMPLE_DATE_ISO.split("-").map(Number);
  const sampleUtc = Date.UTC(y, m - 1, d);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((todayUtc - sampleUtc) / 86_400_000);
}

export function sampleAgeLabel(now: Date = new Date()): string {
  const days = sampleAgeDays(now);
  if (days < 0) return "dated in the future";
  if (days === 0) return "0 days old";
  if (days === 1) return "1 day old";
  return `${days} days old`;
}

/** Per-card badge text, e.g. "Stale sample · Nov 25, 2026 · 27 days old". */
export function staleSampleBadge(now: Date = new Date()): string {
  return `Stale sample · ${SAMPLE_DATE_LABEL} · ${sampleAgeLabel(now)}`;
}

/** Longer banner/topbar wording: frozen figures, never live quotes. */
export function staleSampleBanner(now: Date = new Date()): string {
  return `Stale sample data as of ${SAMPLE_DATE_LABEL} (${sampleAgeLabel(now)}) — figures are frozen at that date, not live quotes`;
}

/** Recompute copy: always the bundled sample, never a fresh/live fetch. */
export const RECOMPUTE_SAMPLE_NOTE =
  `Recompute re-runs the rules on the bundled ${SAMPLE_DATE_LABEL} sample only — it never fetches fresh or live data.`;
