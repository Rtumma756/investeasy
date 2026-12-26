// Data-environment banner (Preview/production isolation, 2026-12-25).
// Renders nothing in production (legacy UI unchanged); labels Preview /
// Development data as separate from production, and warns loudly when the
// environment is ambiguous and storage is fail-closed disabled.
import { currentDataEnv, dataEnvBanner } from "../lib/data-env.mjs";

export default function DataEnvBanner({ demoLabel }: { demoLabel: string }) {
  const dataEnv = currentDataEnv();
  const banner = dataEnvBanner(dataEnv, demoLabel);
  if (!banner) return null;
  const ambiguous = banner.kind === "ambiguous";
  return (
    <div
      role={ambiguous ? "alert" : "status"}
      data-testid="data-env-banner"
      data-data-env={banner.kind}
      style={{
        background: ambiguous ? "#7f1d1d" : "#1e3a5f",
        color: "#fff",
        fontSize: 13,
        lineHeight: 1.4,
        padding: "8px 14px",
        textAlign: "center",
        overflowWrap: "break-word",
      }}
    >
      {banner.text}
    </div>
  );
}
