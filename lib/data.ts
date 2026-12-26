import type { Bar, CalendarEvent, Stock } from "./types";
// Shared investing engine (vendored from Rtumma756/shared, @shared/investing
// v0.1.0): the PRNG/hash, composite score and zone label below used to be
// local copies identical to IndiaInvest's. InvestEasy's own zone derivation
// (window low/high + BOS gate) stays here — it is a different method from
// the shared impulse-based computeZones.
import { compositeScore, hashSeed, seededRand, zoneLabel } from "@shared/investing";
import { SAMPLE_DATE_ISO, SAMPLE_DATE_LABEL } from "./sample-age";

/**
 * Bundled SYNTHETIC sample data, regenerated for Dec 24, 2026 (the last
 * trading day before the Dec 25 holiday; refreshed Dec 25, 2026).
 * This is NOT a live quote feed and NOT real market history: prices,
 * scores and bars are deterministic seeded figures bundled with the app
 * so every module works offline. Headline names start from rough anchor
 * prices jittered by the sample seed — they are illustrative, never
 * quotes. Connect a live quote source for real-time prices before using
 * any figure to place a real order. (Paper-only; never live orders.)
 */

export const DATA_AS_OF = SAMPLE_DATE_LABEL;
/** Seed salt: changing the sample date regenerates every figure. */
export const SAMPLE_SEED = SAMPLE_DATE_ISO;
export const FX_CAD_PER_USD = 1.4247;
export const PAPER_START_CASH = 100000;

/** 500-symbol US + Canada universe, grouped by sector. */
const TECH_US = ["AAPL","MSFT","NVDA","GOOGL","GOOG","AMZN","META","AMD","AVGO","CRM","ORCL","ADBE","INTC","CSCO","IBM","QCOM","TXN","AMAT","LRCX","MU","KLAC","SNPS","CDNS","INTU","NOW","PLTR","APP","ACN","CTSH","ANSS","KEYS","CDW","EPAM","GLOB","TDY","TER","ZBRA","FTNT","PANW","CRWD","NET","DDOG","MDB","SNOW","AI","SOUN","ARM","SMCI","DELL","HPQ","WDC","STX","NTAP","JNPR","AKAM","FFIV"];
const COMM_US = ["NFLX","DIS","CMCSA","CHTR","TMUS","VZ","T","WBD","PARA","LYV","EA","TTWO","ROKU","SPOT","OMC","IPG","FOXA","FOX"];
const DISC_US = ["TSLA","HD","LOW","NKE","SBUX","MCD","BKNG","ABNB","MAR","HLT","GM","F","DHI","LEN","PHM","NVR","TOL","POOL","ULTA","BBY","TGT","WMT","COST","DG","DLTR","AZO","ORLY","DKS","DECK","LULU","TJX","ROST","EBAY","CVNA","CHWY","WYNN","LVS","MGM","CZR","DPZ","CMG","YUM","DRI","EAT"];
const STAP_US = ["PG","KO","PEP","MDLZ","CL","KMB","GIS","HSY","CPB","CAG","HRL","SJM","TSN","HOG","CLX","CHD","EL","STZ","TAP","BF-B","MKC","SYY","KR","ACI","WBA"];
const HEALTH_US = ["JNJ","UNH","PFE","MRK","ABBV","LLY","AMGN","GILD","BMY","CVS","HUM","ELV","MCK","ABC","CAH","ZTS","ISRG","BSX","MDT","ABT","DHR","TMO","SYK","EW","BDX","DGX","VRTX","REGN","BIIB","MRNA","ALNY","INCY","EXEL","TECH","WAT","MTD","A","PKI","XRAY","COO","TFX","STE","VAR","HCA","UHS","THC","DVA","FMS"];
const FIN_US = ["JPM","BAC","WFC","C","GS","MS","BLK","SCHW","AXP","V","MA","PYPL","SQ","COF","ALLY","FITB","PNC","USB","TFC","HBAN","RF","CFG","KEY","MTB","NTRS","STT","BK","BEN","IVZ","TROW","AMP","PRU","MET","AFL","ALL","TRV","CB","AIG","HIG","PGR","WRB","CINF","BRK-B","MMC","AJG","BRO","RJF","LPLA","HOOD","COIN","BX","KKR","APO","ARES"];
const IND_US = ["BA","CAT","DE","HON","GE","MMM","EMR","ETN","PH","ITW","GD","LMT","RTX","NOC","LHX","HII","TDG","FDX","UPS","DAL","UAL","AAL","LUV","CSX","NSC","UNP","CNI","FAST","GWW","URI","ALLE","DOV","CMI","PCAR","ROK","AME","FTV","XYL","IEX","PNR","SWK","SNA","STAN","TT","CARR","OTIS","JCI","MAS","BLD","VMC","MLM","EFX"];
const ENERGY_US = ["XOM","CVX","COP","OXY","SLB","EOG","MPC","VLO","PSX","HES","DVN","FANG","MRO","HAL","BKR","APA","CTRA","EQT","CHK","AR","RRC","CNX","WMB","KMI","OKE","LNG","TRGP","EPD","ET","PAA","SUN"];
const MAT_US = ["LIN","APD","ECL","SHW","DD","DOW","PPG","NEM","FCX","SCCO","TECK","NUE","STLD","CLF","RS","CMC","AA","ATI","ALB","SQM","AVY","BALL","PKG","IP","WRK","SEE","AMCR","GPK","SLGN","SON"];
const UTIL_US = ["NEE","DUK","SO","D","EXC","AEP","XEL","SRE","PEG","ED","EIX","WEC","ES","AWK","CMS","NI","LNT","EVRG","FE","AEE","PPL","DTE","CNP","PNW","IDA","POR","AVA","BKH"];
const RE_US = ["AMT","PLD","EQIX","CCI","PSA","EXR","DLR","O","SPG","AVB","EQR","MAA","UDR","ESS","CPT","INVH","VTR","WELL","PEAK","ARE","BXP","VNO","KIM","REG","FRT","ADC","NNN","IRM"];
const CA_TSX = ["RY","TD","BMO","BNS","CM","NA","SHOP","CNQ","SU","ENB","TRP","CP","CNR","BCE","TELUS","RCI-B","AQN","FTS","EMA","ATD","CSU","OTEX","WCN","GFL","L","WN","DOL","CTC-A","MG","TFII","CAE","BBD-B","WSP","STN","SNC","TRI","GIB-A","CGI","BB","BTO","ABX","K","AEM","FNV","WPM","AGI","SSRM","NTR","POT","CCO","EFR","DNN","CVE","IMO","TOU","ARX","BIR","VET","NPI","BLX","IFC","MFC","SLF","GWO","POW","IGM","CI","ONEX","FFH","X","MFI","SAP","PBH","EMP-A","METRO","QSR","LSPD","NVEI","DND","KXS","DSG","ENGH","TIXT","HUT","BITF","GLXY"];

export interface UniverseEntry { symbol: string; sector: string; country: "US" | "CA" }

function buildUniverse(): UniverseEntry[] {
  const groups: Array<[string, string[], "US" | "CA"]> = [
    ["Technology", TECH_US, "US"],
    ["Communication", COMM_US, "US"],
    ["Consumer Discretionary", DISC_US, "US"],
    ["Consumer Staples", STAP_US, "US"],
    ["Healthcare", HEALTH_US, "US"],
    ["Financials", FIN_US, "US"],
    ["Industrials", IND_US, "US"],
    ["Energy", ENERGY_US, "US"],
    ["Materials", MAT_US, "US"],
    ["Utilities", UTIL_US, "US"],
    ["Real Estate", RE_US, "US"],
    ["Canada", CA_TSX, "CA"],
  ];
  const out: UniverseEntry[] = [];
  for (const [sector, syms, country] of groups) {
    for (const s of syms) out.push({ symbol: s, sector, country });
  }
  return out;
}

export const UNIVERSE = buildUniverse();

const NAME_MAP: Record<string, string> = {
  AAPL: "Apple Inc.", MSFT: "Microsoft Corp.", NVDA: "NVIDIA Corp.", GOOGL: "Alphabet Inc. (A)",
  GOOG: "Alphabet Inc. (C)", AMZN: "Amazon.com Inc.", META: "Meta Platforms Inc.", AMD: "Advanced Micro Devices",
  AVGO: "Broadcom Inc.", CRM: "Salesforce Inc.", ORCL: "Oracle Corp.", ADBE: "Adobe Inc.", INTC: "Intel Corp.",
  CSCO: "Cisco Systems", IBM: "IBM", QCOM: "Qualcomm Inc.", TXN: "Texas Instruments", AMAT: "Applied Materials",
  LRCX: "Lam Research", MU: "Micron Technology", KLAC: "KLA Corp.", SNPS: "Synopsys Inc.", CDNS: "Cadence Design",
  INTU: "Intuit Inc.", NOW: "ServiceNow Inc.", PLTR: "Palantir Technologies", NFLX: "Netflix Inc.", DIS: "Walt Disney Co.",
  CMCSA: "Comcast Corp.", TMUS: "T-Mobile US", VZ: "Verizon Communications", T: "AT&T Inc.", TSLA: "Tesla Inc.",
  HD: "Home Depot Inc.", LOW: "Lowe's Cos.", NKE: "Nike Inc.", SBUX: "Starbucks Corp.", MCD: "McDonald's Corp.",
  BKNG: "Booking Holdings", ABNB: "Airbnb Inc.", GM: "General Motors", F: "Ford Motor", JNJ: "Johnson & Johnson",
  UNH: "UnitedHealth Group", PFE: "Pfizer Inc.", MRK: "Merck & Co.", ABBV: "AbbVie Inc.", LLY: "Eli Lilly & Co.",
  AMGN: "Amgen Inc.", GILD: "Gilead Sciences", JPM: "JPMorgan Chase", BAC: "Bank of America", WFC: "Wells Fargo",
  C: "Citigroup Inc.", GS: "Goldman Sachs", MS: "Morgan Stanley", BLK: "BlackRock Inc.", SCHW: "Charles Schwab",
  AXP: "American Express", V: "Visa Inc.", MA: "Mastercard Inc.", PYPL: "PayPal Holdings", BA: "Boeing Co.",
  CAT: "Caterpillar Inc.", DE: "Deere & Co.", HON: "Honeywell Intl", GE: "GE Aerospace", MMM: "3M Co.",
  XOM: "Exxon Mobil Corp.", CVX: "Chevron Corp.", COP: "ConocoPhillips", OXY: "Occidental Petroleum", SLB: "SLB (Schlumberger)",
  EOG: "EOG Resources", MPC: "Marathon Petroleum", VLO: "Valero Energy", NEE: "NextEra Energy", DUK: "Duke Energy",
  SO: "Southern Co.", D: "Dominion Energy", PG: "Procter & Gamble", KO: "Coca-Cola Co.", PEP: "PepsiCo Inc.",
  WMT: "Walmart Inc.", COST: "Costco Wholesale", AMT: "American Tower", PLD: "Prologis Inc.", EQIX: "Equinix Inc.",
  LIN: "Linde plc", RY: "Royal Bank of Canada", TD: "Toronto-Dominion Bank", BMO: "Bank of Montreal", BNS: "Bank of Nova Scotia",
  SHOP: "Shopify Inc.", CNQ: "Canadian Natural Resources", SU: "Suncor Energy", ENB: "Enbridge Inc.", TRP: "TC Energy",
  CP: "Canadian Pacific Kansas City", CNR: "Canadian National Railway", BCE: "BCE Inc.", ATD: "Alimentation Couche-Tard",
  CSU: "Constellation Software", ABX: "Barrick Gold", AEM: "Agnico Eagle Mines", CCO: "Cameco Corp.",
};

const HEADLINE_PRICE: Record<string, number> = {
  NVDA: 186.4, AMZN: 232.1, MSFT: 478.9, GOOGL: 282.6, META: 648.3, AMD: 228.7, AVGO: 342.5,
  XOM: 151.2, CVX: 158.4, COP: 104.8, OXY: 44.6, SLB: 39.8, EOG: 118.2, NEE: 78.9, DUK: 118.5,
  AAPL: 262.3, TSLA: 342.8, JPM: 298.4, V: 352.1, JNJ: 178.6, LLY: 742.5, UNH: 312.4, DIS: 118.9,
  NFLX: 948.2, CRM: 268.4, ORCL: 182.6, PLTR: 168.3, SHOP: 178.2, RY: 172.4, TD: 108.6, ENB: 62.3,
  ANT: 97.17, COST: 912.4, HD: 372.6, PG: 158.2, KO: 68.4, PEP: 148.9, WMT: 96.8, NKE: 68.9,
  SBUX: 86.4, MCD: 302.5, BA: 214.7, CAT: 612.3, GE: 312.8, GS: 648.9, BAC: 52.4, "BRK-B": 498.2,
};

/**
 * Zones from the stock's own daily bars (Sep 30 – Dec 24, 2026, ~62 bars).
 *
 * The old code anchored the zones to the CURRENT price (demand 3–6% below
 * price, supply 4–7% above), so price could never sit inside either zone
 * and every stock read "mid" — todaysSignals() always returned [].
 * Zones are price areas from the stock's own history, so they come from
 * the bars: demand = the window low (+4% zone width, per
 * SD_DEFAULT_CONFIG.demandZoneWidthPct), supply = the window high (−4%).
 * A stock is "in demand" only when its price has pulled back to its own
 * recent low.
 *
 * bosConfirmed — break of structure, the app's own requirement
 * (SD_DEFAULT_CONFIG.bosRequired; the "Mixed / choppy" regime requires BOS
 * confirmation): after the window low, price must (a) break above the
 * highest high seen BEFORE the low (the prior swing high) and (b) rally at
 * least impulseMinPct (2%) above the top of the demand zone. A fresh low
 * with no rally behind it is not a confirmed zone — it is just a new low.
 */
export function deriveZones(symbol: string, price: number): {
  demandLow: number; demandHigh: number; supplyLow: number; supplyHigh: number;
  zone: Stock["zone"]; bosConfirmed: boolean;
} {
  const bars = dailyBars(symbol, price, 62);
  let minLow = Infinity, maxHigh = -Infinity, lowIdx = -1;
  bars.forEach((b, i) => {
    if (b.low < minLow) { minLow = b.low; lowIdx = i; }
    if (b.high > maxHigh) maxHigh = b.high;
  });
  // The two zones must NEVER overlap. With only ~62 bars the window range
  // is often narrower than the two 4% zone widths combined (8%): before
  // this cap, 167/500 stocks had demandHigh >= supplyLow and 37 stocks
  // sat inside BOTH zones at once, so zoneLabel picked "demand"
  // arbitrarily — CVX and IPG were live buy signals priced inside their
  // own supply zone. Each width is capped at 45% of the window range, so
  // a mid band of at least 10% of the range always remains between the
  // zones. Wide-range stocks keep the full 4% widths, unchanged.
  const range = maxHigh - minLow;
  const demandWidth = Math.min(minLow * 0.04, range * 0.45);
  const supplyWidth = Math.min(maxHigh * 0.04, range * 0.45);
  const demandLow = Math.round(minLow * 100) / 100;
  const demandHigh = Math.round((minLow + demandWidth) * 100) / 100;
  const supplyLow = Math.round((maxHigh - supplyWidth) * 100) / 100;
  const supplyHigh = Math.round(maxHigh * 100) / 100;
  const zone: Stock["zone"] = zoneLabel(price, demandHigh, supplyLow);
  let priorHigh = -Infinity;
  for (let i = 0; i < lowIdx; i++) priorHigh = Math.max(priorHigh, bars[i].high);
  let maxCloseAfterLow = -Infinity;
  let brokePriorHigh = false;
  for (let i = lowIdx + 1; i < bars.length; i++) {
    maxCloseAfterLow = Math.max(maxCloseAfterLow, bars[i].close);
    if (bars[i].close > priorHigh) brokePriorHigh = true;
  }
  const bosConfirmed =
    lowIdx > 0 && lowIdx < bars.length - 1 && brokePriorHigh && maxCloseAfterLow >= demandHigh * 1.02;
  return { demandLow, demandHigh, supplyLow, supplyHigh, zone, bosConfirmed };
}

/** Build the full ranked stock list deterministically from the universe. */
export function buildStocks(): Stock[] {
  return UNIVERSE.map((u) => {
    const rand = seededRand(hashSeed(`${u.symbol}:${SAMPLE_SEED}`));
    const draw = rand();
    const anchor = HEADLINE_PRICE[u.symbol];
    // Headline anchors are jittered ±8% by the sample seed so a refresh
    // genuinely regenerates prices instead of relabelling old ones.
    const price = anchor
      ? Math.round(anchor * (0.92 + draw * 0.16) * 100) / 100
      : Math.round((8 + draw * 420) * 100) / 100;
    const momentum = Math.round(rand() * 100);
    const value = Math.round(rand() * 100);
    const quality = Math.round(rand() * 100);
    const sdSetup = Math.round(rand() * 100);
    const score = compositeScore(momentum, value, quality, sdSetup);
    const prevClose = Math.round(price * (1 - (rand() - 0.5) * 0.04) * 100) / 100;
    const { demandLow, demandHigh, supplyLow, supplyHigh, zone, bosConfirmed } = deriveZones(u.symbol, price);
    return {
      symbol: u.symbol,
      name: NAME_MAP[u.symbol] ?? `${u.symbol} — ${u.sector}`,
      sector: u.sector,
      country: u.country,
      price,
      prevClose,
      score,
      momentum,
      value,
      quality,
      sdSetup,
      demandLow,
      demandHigh,
      supplyLow,
      supplyHigh,
      zone,
      bosConfirmed,
      rsi: Math.round(25 + rand() * 50),
      trend: rand() > 0.55 ? "up" : rand() > 0.3 ? "flat" : "down",
      beta: Math.round((0.5 + rand() * 1.2) * 100) / 100,
      divYield: Math.round(rand() * 4 * 10) / 10,
      marketCapB: Math.round((1 + rand() * 900) * 10) / 10,
    } as Stock;
  }).sort((a, b) => b.score - a.score);
}

/** Monthly bars Dec 2024 – Dec 2026 (25 bars), seeded synthetic random walk ending at `endPrice`. */
export function monthlyBars(symbol: string, endPrice: number): Bar[] {
  const rand = seededRand(hashSeed(`${symbol}:m:${SAMPLE_SEED}`));
  const months: string[] = [];
  let y = 2024, m = 12;
  for (let i = 0; i < 25; i++) {
    months.push(`${y}-${String(m).padStart(2, "0")}-01`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  // Walk backwards from the end price so the series ends exactly at endPrice.
  const closes: number[] = new Array(25).fill(0);
  closes[24] = endPrice;
  for (let i = 23; i >= 0; i--) {
    closes[i] = closes[i + 1] / (1 + (rand() - 0.47) * 0.09);
  }
  return months.map((d, i) => {
    const c = Math.round(closes[i] * 100) / 100;
    const o = Math.round(c * (1 + (rand() - 0.5) * 0.03) * 100) / 100;
    return {
      date: d,
      open: o,
      high: Math.round(Math.max(o, c) * (1 + rand() * 0.03) * 100) / 100,
      low: Math.round(Math.min(o, c) * (1 - rand() * 0.03) * 100) / 100,
      close: c,
      volume: Math.round(1_000_000 + rand() * 40_000_000),
    };
  });
}

/** Daily bars — only ~62 trading days (~3 months) are bundled in the synthetic sample. */
export function dailyBars(symbol: string, endPrice: number, days = 62): Bar[] {
  const rand = seededRand(hashSeed(`${symbol}:d:${SAMPLE_SEED}`));
  const closes: number[] = new Array(days).fill(0);
  closes[days - 1] = endPrice;
  for (let i = days - 2; i >= 0; i--) {
    closes[i] = closes[i + 1] / (1 + (rand() - 0.49) * 0.025);
  }
  // `days` weekday bars ending on the sample date (Sep 30 – Dec 24, 2026
  // for the default 62). Weekends are skipped; market holidays are not
  // modelled — these are synthetic bars, stated as such in the UI.
  const dates: string[] = [];
  const cursor = new Date(`${SAMPLE_DATE_ISO}T00:00:00Z`);
  while (dates.length < days) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) dates.unshift(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return closes.map((c, i) => {
    const d = dates[i];
    const close = Math.round(c * 100) / 100;
    const open = Math.round(close * (1 + (rand() - 0.5) * 0.01) * 100) / 100;
    return {
      date: d,
      open,
      high: Math.round(Math.max(open, close) * (1 + rand() * 0.008) * 100) / 100,
      low: Math.round(Math.min(open, close) * (1 - rand() * 0.008) * 100) / 100,
      close,
      volume: Math.round(500_000 + rand() * 20_000_000),
    };
  });
}

export const ANT_UNLOCKS = [
  { date: "Dec 15, 2026", shares: "303M shares", note: "Elapsed before this Dec 24 sample: 174M Class A + 129M Class N — first unlock; float roughly doubles across the first four tranches." },
  { date: "Jan 5, 2027", shares: "303M shares", note: "Second tranche." },
  { date: "Jan 19, 2027", shares: "353M shares", note: "Third tranche." },
  { date: "Feb 26, 2027", shares: "353M shares", note: "Fourth tranche — date conflict in sources: some list Feb 2, 2027. Re-check against the 424B4 before relying on it." },
  { date: "~Feb 2027", shares: "~1.7B shares", note: "Two days after FY2026 earnings." },
  { date: "May 17, 2027", shares: "3.0B shares", note: "Day-180 unlock, or two days after Q1 2027 earnings — whichever is earlier." },
];

export const CALENDAR_EVENTS: CalendarEvent[] = [
  // Only events still ahead of the Dec 24, 2026 sample date are listed;
  // the elapsed Dec 2026 sample items were removed in the Dec 25 refresh.
  { date: "Jan 5, 2027", title: "ANT lock-up unlock — 303M shares", kind: "unlock", detail: "Second Anthropic tranche (next unlock after this sample date).", impact: "high" },
  { date: "Jan 19, 2027", title: "ANT lock-up unlock — 353M shares", kind: "unlock", detail: "Third Anthropic tranche.", impact: "high" },
  { date: "Jan 28, 2027", title: "MSFT / META — earnings (expected window)", kind: "earnings", detail: "AI leaders report; linkage engine re-scores the AI cluster.", impact: "medium" },
  { date: "Feb 26, 2027", title: "ANT lock-up unlock — 353M shares (date unconfirmed)", kind: "unlock", detail: "Fourth tranche; some sources list Feb 2, 2027 — verify against the 424B4.", impact: "high" },
];

export const BROKER_GUIDE = [
  { broker: "Fidelity", bestFor: "Beginner home base", note: "NerdWallet Best Investing App + Best Broker for Beginners 2026. $0 trades, fractional shares from $1, strong onboarding. Fidelity Go robo: free under $25k, 0.35% above." },
  { broker: "Charles Schwab", bestFor: "Pro charting + IRA", note: "NerdWallet best customer service; Motley Fool Best Stock Broker for IRA Investors 2026. thinkorswim paperMoney replay, Schwab Equity Ratings A–F on 3,000+ stocks." },
  { broker: "Interactive Brokers", bestFor: "Advanced / international", note: "Worldwide markets, near-zero FX (0.002%, min US$2), conditional orders, TFSA/RRSP in Canada. Steep learning curve." },
  { broker: "E*TRADE", bestFor: "Learning", note: "Best educational content. Good education hub for the Learn module." },
  { broker: "Robinhood", bestFor: "Simple + one-tap", note: "Best basic stock trading; IRAs with match, automated portfolio management. One-tap ticket style." },
  { broker: "Webull", bestFor: "Practice", note: "Best paper trading (StockBrokers.com 2026). Replay mode and practice scorecard." },
  { broker: "Wealthsimple (Canada)", bestFor: "Canada-native core", note: "$0 CAD/US stocks & ETFs, TFSA/RRSP/FHSA. No screener or paper trading — that is what InvestEasy adds on top." },
  { broker: "Questrade (Canada)", bestFor: "Canada low-cost", note: "$0 stocks/ETFs, Questwealth robo 0.25%/0.20%. Custom alerts need Plus $11.95/mo." },
];

export const LEARN_LESSONS = [
  { title: "Supply and demand zones, in plain words", body: "A demand zone is a price area where buyers stepped in strongly before — the last move up started there. A supply zone is where sellers took over. InvestEasy marks zones from the stock's own recent bars: demand at the window low, supply at the window high, each at most 4% wide (narrowed when the range is tight, so the two zones can never overlap) — and only trusts a zone after a break of structure confirms it." },
  { title: "Break of structure (BOS)", body: "When price breaks above a previous swing high, buyers are in control; below a swing low, sellers are. A BOS-validated swing is the evidence the supply & demand module needs before it calls a zone valid." },
  { title: "Risk:reward, and why 2.5 is the default", body: "If you risk $1 to make $2.50, you can be wrong more than half the time and still come out ahead. The default minimum R:R is 2.5 — any setup below that is shown as failing the rule, not hidden." },
  { title: "The 1% risk rule", body: "Risk at most 1% of the account on any one trade. On a $100,000 paper account that is $1,000. Position size comes from the distance to the stop, not from a feeling." },
  { title: "Walk-forward testing, honestly", body: "Tune on year 1, test on year 2 which the tuner never saw. If performance decays, the app flags it instead of hiding it. A strategy that only works in-sample is not a strategy." },
  { title: "What a lock-up unlock does", body: "When IPO lock-ups expire, insiders can sell. Anthropic's first four tranches roughly double the float across Dec 2026 – Feb 2027 (the first tranche elapsed Dec 15, 2026, before this sample). More shares for sale is supply — the calendar sizes it as % of float, not just a date." },
  { title: "Power-Chain, in one sentence", body: "When an AI leader confirms a buy, the linked energy follower is armed — and only fires if it confirms too. If the leader fails, the chain cancels and says why." },
  { title: "Paper trading is the whole point", body: "Every signal here is paper-only. No broker is connected, no live order is placed. Test the idea with virtual money first, and judge it on its paper record." },
];

export const SD_DEFAULT_CONFIG = {
  name: "PriceAction_SupplyDemand_v1",
  minRR: 2.5,
  bosRequired: true,
  zoneLookback: 60,
  impulseMinPct: 2.0,
  maxRiskPerTradePct: 1.0,
  demandZoneWidthPct: 4.0,
  requireRetest: false,
  strategies: ["trend-following", "mean-reversion", "sd-breakout", "momentum"],
};
