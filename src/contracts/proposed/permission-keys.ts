// @upstream shahriarkhansakib/Qrew#23
// PROPOSED ADDITIONS TO qrew1 — the permission key format, and the keys of screens that do not ship
// at launch and have no Qrew key yet. Listed in src/contracts/AGENTS.md.
import { z } from "zod";

/** Qrew's two key styles: dot keys (`office.commerce.product.read`) and foundation keys (`office:read`). */
export const PermissionKeySchema = z
  .string()
  .max(120)
  .regex(/^(platform|tenant|office|shared)([.:][a-z_]+)+$/, "Expected a Qrew permission key");

export type PermissionKey = z.infer<typeof PermissionKeySchema>;

/**
 * Keys proposed in shahriarkhansakib/Qrew#23 (post-launch) that Qrew does not enforce yet.
 * Qrew `a93569d` (#76) shipped all 35 previously proposed keys into `qrew-permissions.json`.
 */
export const PROPOSED_PERMISSION_KEYS: readonly PermissionKey[] = [
  "platform.tenant.module.read",
  "platform.tenant.module.update",
  "platform.office.module.read",
  "platform.office.module.update",
];
