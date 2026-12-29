// Speakable ranges / negative currency (2026-12-28): Genie voice read an
// ASCII-hyphen range as subtraction ("$172-179" -> "...dollars minus one
// hundred and seventy nine") and dropped the sign in "-$242.88" (stray
// hyphen, no "minus"). Pure functions; written bubble unchanged.
// Run: npm run test:speakable
import { test } from "node:test";
import assert from "node:assert/strict";
import { toSpeakableChunks, numberToWords } from "../lib/speakable.ts";

const spoken = (s) => toSpeakableChunks(s).join(" ");

test("hyphen range is spoken as a range, not minus", () => {
  const out = spoken("Demand zone $172-179, stop $165.");
  assert.match(out, /one hundred and seventy two to one hundred and seventy nine dollars/);
  assert.doesNotMatch(out, /minus/);
  assert.match(spoken("Range 10-12% expected."), /ten to twelve percent/);
  assert.match(spoken("Target $210-220."), /two hundred and ten to two hundred and twenty dollars/);
});

test("negative currency keeps its sign, no stray hyphen", () => {
  const out = spoken("Loss was -$242.88 (-0.24%).");
  assert.match(out, /minus two hundred and forty two point eight eight dollars/);
  assert.match(out, /minus zero point two four percent/);
  assert.doesNotMatch(out, /-/);
  assert.match(spoken("Down $-5 today."), /minus five dollars/);
});

test("plain negatives and ratios still read correctly", () => {
  assert.match(spoken("Price fell -3% to $97.17."), /minus three percent/);
  assert.match(spoken("R:R is 2.5:1."), /risk to reward is two point five to one/);
  assert.match(spoken("Score 68/100."), /sixty eight out of one hundred/);
});

test("ISO dates and clock times are not ranges/ratios", () => {
  assert.doesNotMatch(spoken("As of 2026-12-24."), / to /);
  assert.doesNotMatch(spoken("Opens 9:15."), / to /);
});

test("tiny decimals in exponential form still speak their digits", () => {
  assert.equal(numberToWords(0.0000001), "zero point zero zero zero zero zero zero one");
});
