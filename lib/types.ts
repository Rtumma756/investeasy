export type Mode = "personal" | "shared";

export interface Stock {
  symbol: string;
  name: string;
  sector: string;
  country: "US" | "CA";
  price: number;
  prevClose: number;
  /** 0-100 composite score */
  score: number;
  momentum: number; // 0-100
  value: number; // 0-100
  quality: number; // 0-100
  sdSetup: number; // 0-100 supply/demand setup quality
  demandLow: number;
  demandHigh: number;
  supplyLow: number;
  supplyHigh: number;
  zone: "demand" | "supply" | "mid";
  /** Break of structure confirmed from the stock's own daily bars (see deriveZones in data.ts). */
  bosConfirmed: boolean;
  rsi: number;
  trend: "up" | "down" | "flat";
  beta: number;
  divYield: number;
  marketCapB: number;
  inWatchlist?: boolean;
  held?: boolean;
}

export interface Bar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Signal {
  symbol: string;
  price: number;
  score: number;
  scoreBreakdown: { momentum: number; value: number; quality: number; sdSetup: number };
  demandLow: number;
  demandHigh: number;
  entry: number;
  stop: number;
  target: number;
  rr: number;
  linkage: "confirmed" | "armed" | "none" | "cancelled";
  linkageNote: string;
  regime: string;
  reason: string;
  caution: string;
  isNewToday: boolean;
}

export interface BacktestResult {
  strategy: string;
  symbol: string;
  totalReturnPct: number;
  maxDrawdownPct: number;
  winRatePct: number;
  trades: number;
  expectancyR: number;
  verdict: "pass" | "fail" | "watch";
  peakScore: number;
  valleyScore: number;
  note: string;
}

export interface ChainStep {
  name: string;
  symbol: string;
  state: "confirmed" | "armed" | "waiting" | "cancelled";
  detail: string;
}

export interface PowerChain {
  id: string;
  leader: string;
  followers: string[];
  status: "confirmed" | "armed" | "cancelled" | "waiting";
  reason: string;
  steps: ChainStep[];
}

export interface CalendarEvent {
  date: string;
  title: string;
  kind: "earnings" | "unlock" | "economic" | "dividend";
  detail: string;
  impact: "high" | "medium" | "low";
}

export interface JournalEntry {
  id: string;
  date: string;
  symbol: string;
  action: string;
  reason: string;
  outcome: string;
  lesson: string;
}

export interface GttOrder {
  id: string;
  symbol: string;
  trigger: number;
  target: number;
  stop: number;
  shares: number;
  status: "standing" | "fired" | "cancelled";
  created: string;
}

export interface Position {
  symbol: string;
  shares: number;
  avgCost: number;
  account: "TFSA" | "RRSP" | "Non-registered" | "IRA";
}
