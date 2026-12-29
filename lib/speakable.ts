/**
 * Speakable text — turns Genie's written reply into something that sounds
 * natural when read out loud, in English.
 *
 * The written bubble keeps the full answer; the spoken version is a
 * simplified transform of it:
 *  - numbers become words (western grouping: thousand / million /
 *    billion), including decimals ("41.2" -> "forty-one point two"),
 *    negatives and percents;
 *  - currency becomes words ("$1,383" -> "one thousand three hundred
 *    and eighty-three dollars");
 *  - tickers and acronyms are spelled letter by letter ("NVDA" ->
 *    "N V D A", "RSI" -> "R S I");
 *  - markdown, bullets and symbols are stripped;
 *  - the result is split into short sentence chunks so Genie speaks with
 *    natural pauses instead of one long robotic utterance.
 *
 * Pure functions — no browser APIs.
 */

const EN_ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
  "seventeen", "eighteen", "nineteen",
];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function under100(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o === 0 ? EN_TENS[t] : `${EN_TENS[t]} ${EN_ONES[o]}`;
}

function integerToWords(n: number): string {
  if (n === 0) return under100(0);
  if (n < 0) return `minus ${integerToWords(-n)}`;
  if (n < 100) return under100(n);
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    const head = `${under100(h)} hundred`;
    return rest === 0 ? head : `${head} and ${integerToWords(rest)}`;
  }
  if (n < 1_000_000) {
    const th = Math.floor(n / 1000);
    const rest = n % 1000;
    const head = `${integerToWords(th)} thousand`;
    return rest === 0 ? head : `${head} ${integerToWords(rest)}`;
  }
  if (n < 1_000_000_000) {
    const m = Math.floor(n / 1_000_000);
    const rest = n % 1_000_000;
    const head = `${integerToWords(m)} million`;
    return rest === 0 ? head : `${head} ${integerToWords(rest)}`;
  }
  const b = Math.floor(n / 1_000_000_000);
  const rest = n % 1_000_000_000;
  const head = `${integerToWords(b)} billion`;
  return rest === 0 ? head : `${head} ${integerToWords(rest)}`;
}

/** "41.2" -> "forty-one point two"; "-0.97" -> "minus zero point nine seven". */
export function numberToWords(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (Number.isInteger(value)) return integerToWords(value);
  const sign = value < 0 ? "minus " : "";
  const abs = Math.abs(value);
  const intPart = Math.floor(abs);
  // String(0.0000001) is "1e-7" (no "."), so expand exponential form
  // before reading the fractional digits or they are silently dropped.
  const absStr = String(abs).includes("e")
    ? abs.toFixed(20).replace(/0+$/, "").replace(/\.$/, "")
    : String(abs);
  const frac = absStr.split(".")[1] ?? "";
  const digits = frac
    .split("")
    .map((d) => under100(Number(d)))
    .join(" ");
  return `${sign}${integerToWords(intPart)} point ${digits}`;
}

/** Turn written text into short speakable sentence chunks. The written
 * text is never modified — only the spoken copy. */
export function toSpeakableChunks(text: string): string[] {
  let s = text;
  s = s.replace(/https?:\/\/\S+/g, " ");
  s = s.replace(/[*#`_~|]/g, " ");
  // Keep parenthetical words, drop the brackets.
  s = s.replace(/\(([^)]*)\)/g, " $1 ");
  // R:R, P/E, D/E
  s = s.replace(/\bR:R\b/g, " risk to reward ");
  s = s.replace(/\bP\/E\b/g, " P E ");
  s = s.replace(/\bD\/E\b/g, " D E ");
  // Ranges: "$172–$179" / "$172-179" / "10-12%" -> "... to ..." (an
  // unspaced hyphen between digits is a range, never subtraction — it
  // used to be spoken as "minus"). Other dashes -> comma. A leading
  // "-3%" has no digit before the hyphen, so negatives are untouched.
  // ISO dates are not ranges: "2026-12-24" -> spoken as separate numbers.
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$1, $2, $3");
  s = s.replace(/(\d)\s*[–—]\s*(\$?\d)/g, "$1 to $2");
  s = s.replace(/(\d)-(\$?\d)/g, "$1 to $2");
  s = s.replace(/[–—]/g, ", ");
  // Ratios: "2.5:1" -> "two point five to one" (colon used to survive).
  // (Decimal-first or ":1" only, so a clock time like 9:15 is untouched.)
  s = s.replace(/(\d+\.\d+)\s*:\s*(\d+(?:\.\d+)?)/g, "$1 to $2");
  s = s.replace(/(\d+)\s*:\s*1\b/g, "$1 to 1");
  // Spell tickers and acronyms letter by letter ("NVDA" -> "N V D A").
  s = s.replace(/\b[A-Z]{2,}\b/g, (tok) => tok.split("").join(" "));
  // Currency ranges first: "$172 to 179" -> both legs in dollars, said once.
  s = s.replace(/\$\s*([\d,]+(?:\.\d+)?)\s+to\s+\$?\s*([\d,]+(?:\.\d+)?)/g,
    (_m, a: string, b: string) =>
      ` ${numberToWords(parseFloat(a.replace(/,/g, "")))} to ${numberToWords(parseFloat(b.replace(/,/g, "")))} dollars `);
  // Currency: "$1,383" -> words + "dollars"; "-$242" / "$-5" keep the sign
  // (the minus used to be dropped, leaving a stray hyphen to be read out).
  s = s.replace(/(-?)\$\s*(-?)([\d,]+(?:\.\d+)?)/g, (_m, signA: string, signB: string, num: string) => {
    const v = parseFloat(num.replace(/,/g, ""));
    const neg = signA === "-" || signB === "-";
    return ` ${neg ? "minus " : ""}${numberToWords(v)} dollars `;
  });
  // Percents: "78%" -> words + "percent".
  s = s.replace(/(-?[\d,]+(?:\.\d+)?)%/g, (_m, num: string) => {
    const v = parseFloat(num.replace(/,/g, ""));
    return ` ${numberToWords(v)} percent `;
  });
  // Scores: "68/100" -> "sixty-eight out of one hundred".
  s = s.replace(/(\d+)\s*\/\s*100/g, (_m, num: string) => {
    const v = parseInt(num, 10);
    return ` ${numberToWords(v)} out of one hundred `;
  });
  // Remaining numbers -> words.
  s = s.replace(/-?\d[\d,]*(\.\d+)?/g, (tok) => {
    const v = parseFloat(tok.replace(/,/g, ""));
    return ` ${numberToWords(v)} `;
  });
  // Drop leftover symbols that read badly out loud.
  s = s.replace(/[$%+<>=/\\]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  if (!s) return [];
  // Split into sentences, then split over-long ones at commas.
  const sentences = s.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= 180) {
      chunks.push(sentence);
      continue;
    }
    let current = "";
    for (const part of sentence.split(/,\s*/)) {
      if ((current + ", " + part).trim().length > 180 && current) {
        chunks.push(current.trim());
        current = part;
      } else {
        current = current ? `${current}, ${part}` : part;
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks.filter(Boolean);
}
