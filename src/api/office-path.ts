/** Who is setting an office up: its own people, or the Qrew team through the platform mirror. */
export type SetupScope = "office" | "platform";

/** Qrew mirrors an office's setup routes under `/platform` (Qrew #141, #142). */
export function officeSetupPath(scope: SetupScope, tenantId: string, officeId: string): string {
  const prefix = scope === "platform" ? "/platform" : "";
  return `${prefix}/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}
