export const HASH_VIEWS = ["home","top20","top500","signals","supply","chain","backtest","paper","portfolio","calendar","journal","robo","learn"] as const;
export type HashView = (typeof HASH_VIEWS)[number] | "stock";
export function parseHash(hash: string): { view: HashView; symbol?: string; valid: boolean } {
  const raw = hash.replace(/^#\/?/, "").trim().toLowerCase();
  if (!raw) return { view: "home", valid: true };
  const [head, sym] = raw.split("/");
  if (head === "stock" && sym) {
    try { return { view: "stock", symbol: decodeURIComponent(sym).toUpperCase(), valid: true }; }
    catch { return { view: "home", valid: false }; } // malformed % escape in crafted link
  }
  if ((HASH_VIEWS as readonly string[]).includes(head)) return { view: head as HashView, valid: true };
  return { view: "home", valid: false };
}
export function hashForView(view: HashView, symbol?: string | null): string {
  return view === "stock" && symbol ? `#stock/${encodeURIComponent(symbol.toUpperCase())}` : `#${view}`;
}
