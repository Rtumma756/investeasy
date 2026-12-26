"use client";

import { useEffect, useState } from "react";
import { staleSampleBadge } from "../lib/sample-age";

/* Per-card frozen-sample badge (Dec 22, 2026 UAT fix): every card/row that
   shows figures carries its own badge with the computed sample age — not
   only the topbar/banner. Age is computed from Dec 24, 2026 at render and
   refreshed after mount, so a static page served days later corrects
   itself instead of showing the build-date age. Shared by the landing
   page (/) and the app (/app) since the Dec 22 reconcile. */
export default function StaleBadge({ compact = false }: { compact?: boolean }) {
  const [label, setLabel] = useState(() => staleSampleBadge());
  useEffect(() => { setLabel(staleSampleBadge()); }, []);
  return (
    <span className={`stale-badge${compact ? " stale-badge-compact" : ""}`} suppressHydrationWarning>
      {label}{compact ? "" : " · frozen, not live"}
    </span>
  );
}
