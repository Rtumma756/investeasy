// Types for lib/data-env.mjs (plain JS so node --test can import the
// exact logic the app ships).
export type DataEnv = "production" | "preview" | "development";
export const DATA_ENVS: DataEnv[];
export function resolveDataEnv(
  raw: string | null | undefined,
  nodeEnv: string | null | undefined,
): DataEnv | null;
export function namespacedKey(base: string, dataEnv: DataEnv | null): string | null;
export function currentDataEnv(env?: Record<string, string | undefined>): DataEnv | null;
export function storageKey(
  base: string,
  env?: Record<string, string | undefined>,
): string | null;
export function dataEnvBanner(
  dataEnv: DataEnv | null,
  demoLabel: string,
): { kind: string; text: string } | null;
