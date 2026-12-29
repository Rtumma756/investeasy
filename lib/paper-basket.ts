/**
 * Basket paper-buy planning (2026-12-29): all-or-nothing validation
 * against the TOTAL basket cost, done before any leg fills.
 *
 * The old handler looped paperBuy() per leg; each leg checked its own
 * $1,000 against the same stale React-state `cash` closure (queued state
 * updates do not change the variable during the loop), so a 3 x $1,000
 * basket with $1,500 cash passed every leg and ended at -$1,500. An
 * unknown symbol mid-basket likewise left earlier legs filled while the
 * toast claimed the basket had stopped. Paper-only; never a live order.
 */
export type BasketPlan =
  | { ok: true; total: number; legs: Array<{ symbol: string; amount: number; price: number; shares: number }> }
  | { ok: false; reason: "empty" | "invalid-amount" | "unknown-symbol" | "insufficient-cash"; total: number; symbol?: string };

export function planBasketBuy(
  symbols: string[],
  amountEach: number,
  cash: number,
  priceOf: (symbol: string) => number,
): BasketPlan {
  const total = symbols.length * amountEach;
  if (symbols.length === 0) return { ok: false, reason: "empty", total: 0 };
  if (!Number.isFinite(amountEach) || amountEach <= 0 || !Number.isFinite(cash)) {
    return { ok: false, reason: "invalid-amount", total: 0 };
  }
  const legs = [];
  for (const symbol of symbols) {
    const price = priceOf(symbol);
    if (!Number.isFinite(price) || price <= 0) {
      return { ok: false, reason: "unknown-symbol", total, symbol };
    }
    legs.push({ symbol, amount: amountEach, price, shares: amountEach / price });
  }
  if (total > cash) return { ok: false, reason: "insufficient-cash", total };
  return { ok: true, total, legs };
}
