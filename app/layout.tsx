import type { Metadata } from "next";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";
import DataEnvBanner from "../components/DataEnvBanner";
import { storageKey } from "../lib/data-env.mjs";

export const metadata: Metadata = {
  title: "InvestEasy Beta — US & Canada Stock Analysis (Paper Trading)",
  description:
    "Free personal stock-analysis tool for US + Canadian stocks: Top 20 sample screen, supply & demand zones, Power-Chain linked triggers, backtesting, paper trading. India-only investing lives in IndiaInvest; strategy backtests live in Strategy Lab (Pilotfolio). A facilitator tool — signals only, never advice, paper-only. Beta: bundled synthetic sample data as of Dec 24, 2026, not live quotes.",
};

// Isolation: theme key namespaced per data environment (production keeps
// the legacy key; ambiguous env = null = theme never read/written).
const THEME_KEY = storageKey("investeasy-theme");
const THEME_INIT = `(function(){try{var k=${JSON.stringify(THEME_KEY)};var t=(k?localStorage.getItem(k):null)||'auto';var d=t==='auto'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;document.documentElement.setAttribute('data-bs-theme',d);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: THEME_INIT,
          }}
        />
      </head>
      <body>
        <DataEnvBanner demoLabel="Paper-only demo data, signals only — never advice" />
        {children}
      </body>
    </html>
  );
}
