// Zone invariant check — guards the Dec 4 zone fix. Run via:
//   bash tests/zones.sh
// (uses tsx, fetched via npx on first run, to execute the repo's own TS.)
//
// What it guards, with the failure that motivated each rule:
//  1. Zones never overlap. Before the fix, 167/500 stocks had
//     demandHigh >= supplyLow (the 62-day range is often < 8%), so 37
//     stocks sat inside BOTH zones and zoneLabel picked "demand"
//     arbitrarily.
//  2. No buy signal sits inside its own supply zone. Before the fix,
//     IPG and CVX were live signals priced inside their supply zone.
//  3. Every stock's label matches zoneLabel recomputed from its zones.
//  4. Power-Chain copy never contradicts the computed data: every dollar
//     figure in a chain card must be one of the named symbol's real
//     price / zone bounds, every score/RSI must match, every zone word
//     must match the symbol's computed zone, and no step may claim
//     "BOS validated" (no current step does; if one returns it must be
//     gated on that stock's bosConfirmed).
//  5. Today's signals count stays above 0 (the original d084585 guard).
import { buildStocks } from "../lib/data";
import { todaysSignals, computeRegime, powerChains } from "../lib/engine";
import { zoneLabel } from "@shared/investing";

let failures = 0;
const fail = (msg: string) => { failures++; console.error(`FAIL: ${msg}`); };
const ok = (msg: string) => console.log(`PASS: ${msg}`);

const stocks = buildStocks();
const by = (sym: string) => stocks.find((s) => s.symbol === sym)!;

// 1. Zones never overlap (a mid band always remains).
const overlapping = stocks.filter((s) => s.demandHigh >= s.supplyLow);
if (overlapping.length === 0) ok("no stock has overlapping demand/supply zones (500/500)");
else fail(`${overlapping.length} stocks have demandHigh >= supplyLow, e.g. ${overlapping.slice(0, 5).map((s) => s.symbol).join(", ")}`);

// 2. No signal inside its own supply zone (and every signal is genuinely in demand + BOS + score>=45).
const regime = computeRegime(stocks);
const signals = todaysSignals(stocks, regime.label);
const badSignals = signals.filter((g) => {
  const s = by(g.symbol);
  return !(g.price <= s.demandHigh && g.price < s.supplyLow && s.bosConfirmed && s.score >= 45);
});
if (badSignals.length === 0) ok(`all ${signals.length} signals are in-demand, outside their supply zone, BOS-confirmed, score>=45`);
else fail(`signals violating the zone/BOS/score rule: ${badSignals.map((g) => g.symbol).join(", ")}`);

// 3. Labels match zoneLabel recomputed from the zones.
const mismatched = stocks.filter((s) => zoneLabel(s.price, s.demandHigh, s.supplyLow) !== s.zone);
if (mismatched.length === 0) ok("every stock's zone label matches zoneLabel(price, demandHigh, supplyLow)");
else fail(`label mismatches: ${mismatched.map((s) => s.symbol).join(", ")}`);

// 4. Power-Chain copy agrees with computed data.
const chains = powerChains(stocks);
const chainText = chains.map((c) => `${c.reason} ${c.steps.map((st) => st.detail).join(" ")}`).join(" ");
if (/BOS validated/i.test(chainText)) fail("chain copy claims 'BOS validated' — no step may claim it unless that stock's bosConfirmed is true");
else ok("no chain step claims 'BOS validated'");
for (const c of chains) {
  for (const st of c.steps) {
    const s = by(st.symbol);
    // Every $X.XX figure must be one of this symbol's real price/zone bounds.
    for (const m of st.detail.matchAll(/\$(\d+\.\d{2})/g)) {
      const v = parseFloat(m[1]);
      const real = [s.price, s.demandLow, s.demandHigh, s.supplyLow, s.supplyHigh];
      if (!real.some((r) => Math.abs(r - v) < 0.011)) fail(`${c.id} step ${st.symbol}: $${v.toFixed(2)} is not a real figure for ${st.symbol} (price $${s.price}, demand $${s.demandLow}-$${s.demandHigh}, supply $${s.supplyLow}-$${s.supplyHigh})`);
    }
    // Every "score N" must match; every "RSI N" must match; zone words must match.
    const scoreM = st.detail.match(/score (\d+)/);
    if (scoreM && parseInt(scoreM[1], 10) !== s.score) fail(`${c.id} step ${st.symbol}: score ${scoreM[1]} != computed ${s.score}`);
    const rsiM = st.detail.match(/RSI (\d+)/);
    if (rsiM && parseInt(rsiM[1], 10) !== s.rsi) fail(`${c.id} step ${st.symbol}: RSI ${rsiM[1]} != computed ${s.rsi}`);
    const zwM = st.detail.match(/(demand|supply|mid)-zone/);
    if (zwM && zwM[1] !== s.zone) fail(`${c.id} step ${st.symbol}: zone word "${zwM[1]}" != computed "${s.zone}"`);
  }
  // The reason must not claim a zone figure that is not that symbol's demand zone.
  for (const m of c.reason.matchAll(/\$(\d+\.\d{2})–\$(\d+\.\d{2})/g)) {
    const lo = parseFloat(m[1]), hi = parseFloat(m[2]);
    const owner = stocks.find((s) => Math.abs(s.demandLow - lo) < 0.011 && Math.abs(s.demandHigh - hi) < 0.011);
    if (!owner) fail(`${c.id} reason cites demand zone $${lo.toFixed(2)}–$${hi.toFixed(2)} which matches no stock's computed demand zone`);
  }
}
if (failures === 0) ok("Power-Chain figures match computed data");

// 5. Signals exist at all.
if (signals.length > 0) ok(`today's signals count is ${signals.length} (> 0)`);
else fail("today's signals count is 0 — Signals page is empty again");

console.log(`RESULT: ${failures === 0 ? "ZONE INVARIANTS GREEN" : `${failures} failure(s) — ZONE INVARIANTS RED, do not ship.`} (signals: ${signals.length})`);
process.exit(failures === 0 ? 0 : 1);
