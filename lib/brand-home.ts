/* Shared brand/logo "home" click handling for the landing page (/) and
   the app (/app).
 *
 * Defect (Dec 22, 2026 re-UAT): from landing /#free, clicking the
 * InvestEasy logo changed the URL to / but the viewport stayed on the
 * Free section — Next's same-page Link navigation removed the hash
 * without scrolling to the hero. Back restored /#free, and that Back
 * behaviour must be preserved.
 *
 * Landing (no onHome): when already on the home path, take over the
 * click — push the bare home path as a new history entry (only when
 * there is a hash/query to clear or the page is scrolled, so clicking
 * the logo at the very top adds no duplicate entry), then scroll to
 * the top instantly. Because the previous entry (e.g. /#free) keeps
 * its saved scroll position, Back returns to that section and
 * Forward returns to the hero at the top. Modified clicks
 * (cmd/ctrl/shift/alt, middle button) and clicks from another path
 * are left to the browser/Link untouched.
 *
 * App (onHome given): the brand is a button inside the hash-routed
 * app, so home navigation goes through the app's own setView("home")
 * — which pushes #home from another view (Back returns there),
 * canonicalises in place when already home (no duplicate entry), and
 * scrolls to the heading. The handler just routes the click there.
 */

export interface BrandHomeClickEvent {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  preventDefault(): void;
}

export interface BrandHomeEnv {
  location: { pathname: string; hash: string; search?: string };
  history: { pushState(data: unknown, unused: string, url?: string): void };
  scrollY: number;
  scrollTo(options: { top: number; left: number; behavior: "instant" }): void;
}

/**
 * Handle a brand/logo home click. Returns true when the click was
 * taken over (landing same-path scroll-top, or app onHome), false
 * when default navigation should proceed.
 */
export function handleBrandHomeClick(
  event: BrandHomeClickEvent,
  homePath: string,
  onHome?: () => void,
  env?: BrandHomeEnv,
): boolean {
  if (onHome) {
    event.preventDefault();
    onHome();
    return true;
  }
  // Let modified clicks open a new tab/window as the user asked.
  if (
    (event.button !== undefined && event.button !== 0) ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return false;
  }
  const win =
    env ??
    (typeof window !== "undefined" ? (window as unknown as BrandHomeEnv) : undefined);
  if (!win || win.location.pathname !== homePath) return false;

  event.preventDefault();
  // A real URL change (hash/query to clear) or a scrolled page earns a
  // new entry so Back restores the section/position we came from —
  // the exact behaviour the plain Link had. Already bare + at the top:
  // nothing to do, and no duplicate entry to make Back look dead.
  if (win.location.hash !== "" || (win.location.search ?? "") !== "" || win.scrollY > 0) {
    win.history.pushState(null, "", homePath);
  }
  win.scrollTo({ top: 0, left: 0, behavior: "instant" });
  return true;
}
