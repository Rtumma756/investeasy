import InvestEasyApp from "../../components/InvestEasyApp";

/* The app itself, one click from the landing page at /. The landing move
   (Dec 6, 2026) only re-homed this component: app/page.tsx became
   components/InvestEasyApp.tsx, rendered here. No screen, data, seed or
   entry flow inside the app changed. */
export default function AppPage() {
  return <InvestEasyApp />;
}
