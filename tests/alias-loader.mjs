// Node test loader (Dec 22, 2026 reconcile): lib/data.ts and lib/engine.ts
// import the vendored shared engine via the tsconfig path alias
// "@shared/investing", which Next/tsx resolve but plain `node --test`
// does not. This hook maps that one alias (and extensionless relative
// imports inside the shared package) so the audit tests can import the
// real engine with no extra dependencies.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@shared/investing") {
    return {
      url: new URL("../lib/@shared/investing/src/index.ts", import.meta.url).href,
      shortCircuit: true,
    };
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    try {
      return await nextResolve(specifier, context);
    } catch {
      return nextResolve(`${specifier}.ts`, context);
    }
  }
  return nextResolve(specifier, context);
}
