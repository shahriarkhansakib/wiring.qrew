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
 * Keys proposed in shahriarkhansakib/Qrew#23 (post-launch). Qrew does not enforce these yet. When it
 * ships one, use Qrew's name and remove it here; never add a key that #23 does not list.
 */
export const PROPOSED_PERMISSION_KEYS = [
  "office.commerce.review.moderate",
  "office.commerce.supplier.archive",
  "office.commerce.supplier.create",
  "office.commerce.supplier.read",
  "office.commerce.supplier.update",
  "office.finance.invoice_template.author_formula",
  "office.finance.invoice_template.create",
  "office.finance.invoice_template.delete",
  "office.finance.invoice_template.read",
  "office.finance.invoice_template.update",
  "office.finance.requisition.approve",
  "office.finance.requisition.create",
  "office.finance.requisition.disburse",
  "office.finance.requisition.read",
  "office.finance.requisition.reject",
  "office.finance.requisition.update_amount",
  "office.finance.wallet.read",
  "office.ops.file.advance_stage",
  "office.ops.file.archive",
  "office.ops.file.create",
  "office.ops.file.read",
  "office.ops.file.update",
  "office.settings.read",
  "office.settings.update",
  "office.workspace.activity.read",
  "office.workspace.read",
  "office.workspace.task.create",
  "office.workspace.task.read",
  "office.workspace.task.update",
  "platform.blueprint.read",
  "platform.office.manage",
  "platform.support.read",
  "platform.tenant.read_archived",
  "platform.theme.manage",
  "platform.theme.read",
] as const;
