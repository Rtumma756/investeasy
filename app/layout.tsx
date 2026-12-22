import type { Metadata } from "next";
import "bootstrap/dist/css/bootstrap.min.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "InvestEasy Beta — Stock Analysis (Paper Trading)",
  description:
    "Free personal stock-analysis tool for US + Canadian stocks. Top 500 ranking, supply & demand, Power-Chain linked triggers, backtesting, paper trading. A facilitator tool — signals only, never advice, paper-only. Beta: bundled sample data as of Nov 25, 2026, not live quotes.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('investeasy-theme')||'auto';var d=t==='auto'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;document.documentElement.setAttribute('data-bs-theme',d);}catch(e){}})();`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
