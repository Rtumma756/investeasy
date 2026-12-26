// Preview/production data isolation (2026-12-25, Preview only round).
//
// These apps keep all user data in the browser (localStorage / IndexedDB);
// there is no server database. Browser storage is already origin-scoped,
// but Preview and production must ALSO never share a storage namespace if
// they are ever served from one origin (custom domain, alias, or local
// proxy), and a build whose environment cannot be proven must not guess
// the production namespace. So every storage key is namespaced by the
// deployment environment, chosen only from Vercel's injected VERCEL_ENV
// (baked into the client at build time as NEXT_PUBLIC_DATA_ENV via
// next.config; read at runtime on the server) — never from client input,
// URL, or hostname.
//
//   production  -> legacy key, unchanged (existing production data, no
//                  migration, no copy)
//   preview     -> "<key>:preview"
//   development -> "<key>:development"
//   ambiguous   -> null: FAIL CLOSED. A production-mode build with a
//                  missing/unknown VERCEL_ENV reads and writes NOTHING;
//                  the app shows fresh demo data in memory only and a
//                  banner says storage is disabled. Local `next dev` /
//                  tests (NODE_ENV=development|test) count as development
//                  so local work never touches a production namespace;
//                  a local production build must set VERCEL_ENV explicitly
//                  (e.g. VERCEL_ENV=development npm run build).

export const DATA_ENVS = ["production", "preview", "development"];

/** Normalise a raw VERCEL_ENV value; unknown/missing -> null (ambiguous),
 *  except local dev/test runs which are development by definition. */
export function resolveDataEnv(raw, nodeEnv) {
  const v = String(raw ?? "").trim().toLowerCase();
  if (DATA_ENVS.includes(v)) return v;
  if (v === "" && (nodeEnv === "development" || nodeEnv === "test")) {
    return "development";
  }
  return null;
}

/** Storage key for a base key in an environment. Production keeps the
 *  legacy base key byte-for-byte; ambiguous (null) returns null. */
export function namespacedKey(base, dataEnv) {
  if (!dataEnv) return null;
  if (dataEnv === "production") return base;
  if (dataEnv === "preview" || dataEnv === "development") {
    return `${base}:${dataEnv}`;
  }
  return null;
}

/** Current deployment data environment, or null when ambiguous.
 *  Server: VERCEL_ENV at runtime. Client: NEXT_PUBLIC_DATA_ENV baked at
 *  build time from VERCEL_ENV (see next.config). The process.env reads
 *  below MUST stay literal member expressions — Next.js only inlines
 *  NEXT_PUBLIC_* / NODE_ENV for literal `process.env.X` reads, so going
 *  through an env object would leave the client with no baked value and
 *  storage would fail closed in every browser (caught by tester). */
export function currentDataEnv(env) {
  if (env) {
    return resolveDataEnv(env.VERCEL_ENV ?? env.NEXT_PUBLIC_DATA_ENV, env.NODE_ENV);
  }
  const raw = process.env.VERCEL_ENV ?? process.env.NEXT_PUBLIC_DATA_ENV;
  return resolveDataEnv(raw, process.env.NODE_ENV);
}

/** Namespaced storage key for this deployment, or null = fail closed
 *  (caller must not read or write any storage). */
export function storageKey(base, env) {
  return namespacedKey(base, currentDataEnv(env));
}

/** Banner copy for non-production environments; null in production
 *  (production UI is unchanged). `demoLabel` names the demo data kind,
 *  e.g. "Synthetic demo data only" / "Paper-only demo data". */
export function dataEnvBanner(dataEnv, demoLabel) {
  if (dataEnv === "production") return null;
  if (!dataEnv) {
    return {
      kind: "ambiguous",
      text: "Storage disabled — the data environment could not be proven (VERCEL_ENV missing or unknown), so nothing is read or saved. Showing fresh demo data only.",
    };
  }
  const label = dataEnv === "preview" ? "Preview" : "Development";
  return {
    kind: dataEnv,
    text: `${label} data — separate from production. ${demoLabel}; changes here never touch production data.`,
  };
}
