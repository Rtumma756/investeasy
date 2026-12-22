import Link from "next/link";
import { DATA_AS_OF, PAPER_START_CASH, buildStocks } from "../lib/data";
import { MIN_RR_DEFAULT, computeRegime, todaysSignals } from "../lib/engine";
import StaleBadge from "../components/StaleBadge";
import BrandHomeLink from "../components/BrandHomeLink";
import { staleSampleBanner } from "../lib/sample-age";

/* Landing page — the front door (pattern W6 in
   ~/workspace/design-templates/TEMPLATES.md; Framer picks Clario + Asset
   for finance dashboards). The app itself lives one click away at /app.
   Every figure below is computed from the same bundled data and engine
   the app uses — never hard-coded showcase numbers (QUALITY-BAR rule 10).
   Money figures keep exactly 2 decimals, like the app. */
export default function Landing() {
  const stocks = buildStocks();
  const regime = computeRegime(stocks);
  const signals = todaysSignals(stocks, regime.label);
  const top3 = stocks.slice(0, 3);
  const rr = MIN_RR_DEFAULT.toFixed(1);
  const cash = PAPER_START_CASH.toLocaleString("en-CA", { maximumFractionDigits: 0 });

  return (
    <div className="landing">
      {/* Sticky nav (W6): logo, links, one CTA. */}
      <header className="landing-nav sticky-top">
        <div className="container d-flex align-items-center gap-3 py-2">
          <BrandHomeLink href="/" className="landing-brand text-decoration-none">InvestEasy</BrandHomeLink>
          <span className="badge bg-warning text-dark">Beta</span>
          <span className="badge bg-success d-none d-sm-inline">Free</span>
          <nav className="ms-auto d-flex align-items-center gap-3" aria-label="Landing">
            <a className="landing-nav-link d-none d-md-inline" href="#how-it-works">How it works</a>
            <a className="landing-nav-link d-none d-md-inline" href="#features">Features</a>
            <a className="landing-nav-link d-none d-md-inline" href="#free">Free</a>
            <Link href="/app" className="btn btn-primary btn-sm fw-bold">Open app →</Link>
          </nav>
        </div>
      </header>

      <main className="container">
        {/* Hero (W6 + Clario/Asset): headline + one-line value + dual CTA +
            a sample dashboard card — computed from the bundled Nov 25, 2026 sample data (stale, frozen, never advice). */}
        <section className="landing-hero landing-anim" aria-labelledby="landing-title">
          <div className="row align-items-center g-4">
            <div className="col-lg-7">
              <p className="landing-pill mb-3">Beta · Free · US + Canada · Paper-only · Nov 25 sample</p>
              <h1 id="landing-title" className="display-5 fw-bold mb-3">US &amp; Canada stocks, ranked.</h1>
              <p className="lead mb-4">
                {`Sample signals from the frozen Nov 25, 2026 snapshot, with the rule behind each one — entry, stop, target — ranked from the Top 500 sample. Practise on a virtual $${cash}. Stale sample, paper-only, never advice, never a live order.`}
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Link href="/app" className="btn btn-light btn-lg px-4 fw-bold">Launch app →</Link>
                <a href="#how-it-works" className="btn btn-outline-light btn-lg px-4">See how it works</a>
              </div>
              <p className="small mt-3 mb-0 opacity-75">Signals only — never advice. Paper trading only; no live orders, ever.</p>
            </div>
            <div className="col-lg-5">
              {/* Asset-style dashboard visual: computed sample figures (stale). */}
              <div className="card landing-today shadow">
                <div className="card-body">
                  <p className="text-muted small mb-1">Sample snapshot — {`data as of ${DATA_AS_OF}`} (stale, frozen)</p>
                  <p className="mb-2"><StaleBadge /></p>
                  <p className="display-6 fw-bold mb-0">{signals.length}</p>
                  <p className="mb-2">sample setups from the Top 500 — not advice</p>
                  <p className="small mb-3"><span className="badge bg-success">{regime.label}</span> <span className="text-muted">sample market regime</span></p>
                  <p className="small fw-bold mb-1">Top of the sample ranking — ranking leaders</p>
                  <p className="small text-muted mb-1">Ranking leaders — not necessarily signal setups. The {signals.length} sample setups are listed separately in Sample Signals.</p>
                  <ul className="list-unstyled mb-0">
                    {top3.map((s, i) => (
                      <li key={s.symbol} className="d-flex justify-content-between border-top py-1">
                        <span>{i + 1}. <strong>{s.symbol}</strong> <span className="text-muted">{s.name}</span></span>
                        <span>Score <strong>{s.score}</strong> · ${s.price.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href="/app#signals" className="btn btn-primary btn-sm w-100 mt-3">See all sample signals (Nov 25) →</Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Proof band (W6 + Saasbright/Tessel stats rhythm): computed numbers. */}
        <section className="landing-anim my-4" style={{ animationDelay: "0.08s" }} aria-label="At a glance">
          <div className="row g-3">
            <div className="col-6 col-lg-3"><div className="card landing-stat h-100"><div className="card-body"><p className="display-6 fw-bold mb-0">{stocks.length}</p><p className="text-muted small mb-0">US + Canada stocks in the sample ranking</p></div></div></div>
            <div className="col-6 col-lg-3"><div className="card landing-stat h-100"><div className="card-body"><p className="display-6 fw-bold mb-0">{signals.length}</p><p className="text-muted small mb-0">sample setups (Nov 25, stale)</p></div></div></div>
            <div className="col-6 col-lg-3"><div className="card landing-stat h-100"><div className="card-body"><p className="display-6 fw-bold mb-0">20</p><p className="text-muted small mb-0">Top 20 Sample Screen, ranked by one score</p></div></div></div>
            <div className="col-6 col-lg-3"><div className="card landing-stat h-100"><div className="card-body"><p className="display-6 fw-bold mb-0">${cash}</p><p className="text-muted small mb-0">virtual paper account — no real money</p></div></div></div>
          </div>
        </section>

        {/* Features (W6 three-column cards; Clario/Asset six-card grid):
            short cards, visuals over paragraphs. */}
        <section id="features" className="landing-anim my-5" style={{ animationDelay: "0.12s" }} aria-labelledby="features-title">
          <h2 id="features-title" className="h3 mb-1">What it does</h2>
          <p className="text-muted mb-3">Six tools, one sample ranking. Every sample setup shows its rule basis.</p>
          <div className="row g-3">
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body">
              <svg className="landing-feature-icon" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true"><rect x="2" y="16" width="8" height="10" rx="1" fill="#2563eb"/><rect x="16" y="9" width="8" height="17" rx="1" fill="#2563eb" opacity="0.7"/><rect x="30" y="2" width="8" height="24" rx="1" fill="#2563eb" opacity="0.45"/></svg>
              <h3 className="h6 mt-2">Top 20 Sample Screen</h3><p className="text-muted small mb-0">The head of the Top 500 sample — not a buy list — ranked by one composite score: momentum 30%, value 20%, quality 20%, supply/demand 30%.</p>
            </div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body">
              <svg className="landing-feature-icon" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true"><rect x="2" y="3" width="36" height="6" rx="1" fill="#dc2626" opacity="0.55"/><rect x="2" y="19" width="36" height="6" rx="1" fill="#16a34a" opacity="0.55"/><circle cx="34" cy="14" r="3" fill="#0f172a"/></svg>
              <h3 className="h6 mt-2">Supply &amp; demand zones (sample)</h3><p className="text-muted small mb-0">Zones from each stock&apos;s own recent bars — demand at the window low, supply at the window high — confirmed by a break of structure.</p>
            </div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body">
              <svg className="landing-feature-icon" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true"><line x1="2" y1="14" x2="38" y2="14" stroke="#94a3b8" strokeWidth="2"/><circle cx="10" cy="14" r="4" fill="#16a34a"/><circle cx="22" cy="14" r="4" fill="#dc2626"/><circle cx="33" cy="14" r="4" fill="#2563eb"/></svg>
              <h3 className="h6 mt-2">Entry · Stop · Target</h3><p className="text-muted small mb-0">{`Every sample setup carries its levels at R:R ${rr}:1 — entry, stop and target, labelled, no guessing. Paper-only, never advice.`}</p>
            </div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body">
              <svg className="landing-feature-icon" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true"><polyline points="2,22 10,16 18,18 26,8 38,4" fill="none" stroke="#2563eb" strokeWidth="2"/><circle cx="38" cy="4" r="2.5" fill="#2563eb"/></svg>
              <h3 className="h6 mt-2">Backtesting, honestly</h3><p className="text-muted small mb-0">2-year backtest per stock, walk-forward split, time-machine test with no look-ahead. Losing strategies are shown, not hidden.</p>
            </div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body">
              <svg className="landing-feature-icon" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true"><rect x="2" y="5" width="36" height="18" rx="3" fill="none" stroke="#2563eb" strokeWidth="2"/><line x1="2" y1="11" x2="38" y2="11" stroke="#2563eb" strokeWidth="2"/></svg>
              <h3 className="h6 mt-2">Paper trading</h3><p className="text-muted small mb-0">{`Virtual $${cash}, fractional shares, standing triggers, basket orders. No broker connected — no live order, ever.`}</p>
            </div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body">
              <svg className="landing-feature-icon" width="40" height="28" viewBox="0 0 40 28" aria-hidden="true"><circle cx="20" cy="14" r="12" fill="none" stroke="#2563eb" strokeWidth="2"/><path d="M20 14 L20 3 A12 12 0 0 1 31 20 Z" fill="#2563eb" opacity="0.7"/></svg>
              <h3 className="h6 mt-2">TFSA / RRSP tracking</h3><p className="text-muted small mb-0">Portfolio across TFSA, RRSP, non-registered and IRA, with CAD totals at the bundled sample FX rate (not live).</p>
            </div></div></div>
          </div>
        </section>

        {/* How it works — 3 steps (standing 3-step pattern; same copy as
            the in-app How it works, which stays untouched inside the app). */}
        <section id="how-it-works" className="landing-anim my-5" style={{ animationDelay: "0.16s" }} aria-labelledby="how-title">
          <h2 id="how-title" className="h3 mb-1">How it works — 3 steps</h2>
          <p className="text-muted mb-3">Three moves, then judge the idea on its paper record.</p>
          <div className="row g-3">
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><p className="landing-step-num mb-1">1</p><h3 className="h6">See the Top 20 Sample Screen</h3><p className="text-muted small mb-3">The head of the US + Canada Top 500 sample, ranked by one composite score — not a buy list.</p><Link href="/app#top20" className="btn btn-sm btn-primary">Top 20 Sample Screen →</Link></div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><p className="landing-step-num mb-1">2</p><h3 className="h6">Check the sample setup</h3><p className="text-muted small mb-3">{`Demand zone, break of structure, entry / stop / target at R:R ${rr}:1 — the rule basis is shown.`}</p><Link href="/app#signals" className="btn btn-sm btn-primary">Sample Signals (Nov 25) →</Link></div></div></div>
            <div className="col-md-4"><div className="card card-lift h-100"><div className="card-body"><p className="landing-step-num mb-1">3</p><h3 className="h6">Practise it — paper only</h3><p className="text-muted small mb-3">{`Virtual $${cash}. No broker, no live order, ever. Judge the idea on its paper record.`}</p><Link href="/app#paper" className="btn btn-sm btn-success">Paper trading →</Link></div></div></div>
          </div>
        </section>

        {/* Free note (always-free rule) + the stance, kept on the front door
            exactly as it is inside the app. */}
        <section id="free" className="landing-anim my-5" style={{ animationDelay: "0.2s" }} aria-labelledby="free-title">
          <div className="card landing-free">
            <div className="card-body text-center py-4">
              <h2 id="free-title" className="h3 mb-2">Free — no account, no card, no paywall.</h2>
              <p className="text-muted mb-3">Free now. A future freemium step is a decision for later — nothing here asks you to pay.</p>
              <p className="small mb-0">Signals only — never advice. Paper trading only; no live orders, ever. Beta: figures are the stale Nov 25, 2026 sample.</p>
            </div>
          </div>
        </section>

        {/* Which app is which — scope stays clear on the front door too. */}
        <section className="landing-anim my-5" style={{ animationDelay: "0.24s" }} aria-labelledby="which-title">
          <h2 id="which-title" className="h3 mb-1">Which app is which</h2>
          <p className="text-muted mb-3">Three apps, three jobs — never confused.</p>
          <div className="row g-3">
            <div className="col-md-4"><div className="card h-100 border-primary"><div className="card-body"><h3 className="h6">InvestEasy — you are here</h3><p className="text-muted small mb-0">US + Canada stocks. Top 20 sample screen + supply &amp; demand zones, Power-Chain triggers, $100k paper trading, TFSA/RRSP tracking. Beta, stale Nov 25 sample, never advice.</p></div></div></div>
            <div className="col-md-4"><div className="card h-100"><div className="card-body"><h3 className="h6">IndiaInvest — India only</h3><p className="text-muted small mb-2">NSE NIFTY 50/500 and BSE stocks, ranked signals, paper trading in ₹. No US or Canadian stocks.</p><a className="btn btn-sm btn-outline-secondary" href="https://indiainvest.vercel.app/" rel="noreferrer">Open IndiaInvest →</a></div></div></div>
            <div className="col-md-4"><div className="card h-100"><div className="card-body"><h3 className="h6">Strategy Lab — strategies</h3><p className="text-muted small mb-2">Pilotfolio: six AI-model strategies, leaderboard, 2-year History Lab. For testing strategies, not picking single stocks.</p><a className="btn btn-sm btn-outline-secondary" href="https://pilotfolio.vercel.app/" rel="noreferrer">Open Strategy Lab →</a></div></div></div>
          </div>
        </section>

        {/* Data honesty (standing rule 4) — on the front door, not just in the app. */}
        <section className="landing-anim my-4" style={{ animationDelay: "0.28s" }}>
          <div className="alert alert-info small mb-0">
            <strong suppressHydrationWarning>{staleSampleBanner()}.</strong> Beta — signals/paper only, never advice.
            <span> Daily bars cover only ~62 trading days (~3 months, Aug 28 – Nov 25, 2026) because the free quote source serves that much. The 2-year validation runs on bundled monthly sample bars (Nov 2024 – Nov 2026).</span>
          </div>
        </section>

        {/* Closing CTA (W6) + minimal footer. */}
        <section className="landing-anim text-center my-5" style={{ animationDelay: "0.32s" }}>
          <h2 className="h3 mb-2">See the Nov 25 sample signals.</h2>
          <p className="text-muted mb-3">Ranked, with the rule behind each one. Beta, free, paper-only, never advice.</p>
          <Link href="/app#signals" className="btn btn-primary btn-lg px-5 fw-bold">See sample signals (Nov 25) →</Link>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="container py-3 d-flex flex-wrap gap-2 justify-content-between">
          <span className="small text-muted">InvestEasy Beta — US + Canada stock analysis on the stale Nov 25, 2026 sample. Signals only, never advice. Paper-only.</span>
          <Link href="/app" className="small">Open app →</Link>
        </div>
      </footer>
    </div>
  );
}
