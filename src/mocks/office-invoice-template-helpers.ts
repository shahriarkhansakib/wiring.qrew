import {
  OFFICE_ERROR_CODES as CODES,
  OfficeInvoiceTemplateRouteParamsSchema,
  type InvoiceTemplateDto,
} from "@/contracts";
import { DAGFormulaEngine } from "@/lib/dag-formula-engine";
import type { DataStore } from "@/lib/data-store";
import type { InvoiceTemplate } from "@/lib/types";
import { errorResponse, validationErrorResponse } from "./http";
import { resolveOffice, type OfficeMockState } from "./office-state";

const BUILTIN_EXPENSE_TOKENS = new Set([
  "LEVY_FUND",
  "MMD",
  "TRANSPORTATION",
  "OFFICE",
  "OTHERS",
]);

export function toInvoiceTemplateDto(tpl: InvoiceTemplate): InvoiceTemplateDto {
  return {
    ...tpl,
    status: tpl.status === "Archived" ? "Archived" : "Active",
    isDefault: Boolean(tpl.isDefault),
    currency: (tpl.currency || "USD").toUpperCase(),
    currencySymbol: tpl.currencySymbol || "$",
    globalConstants: tpl.globalConstants ?? {},
    localConstants: tpl.localConstants ?? {},
    sections: tpl.sections ?? [],
    grandTotal: tpl.grandTotal ?? { token: "TOTAL", label: "TOTAL", equation: "0" },
  };
}

export function collectValidTokenPool(tpl: InvoiceTemplate): Set<string> {
  const pool = new Set<string>(BUILTIN_EXPENSE_TOKENS);
  for (const key of Object.keys(tpl.globalConstants ?? {})) {
    const clean = key.trim().toUpperCase();
    if (clean) pool.add(clean);
  }
  for (const key of Object.keys(tpl.localConstants ?? {})) {
    const clean = key.trim().toUpperCase();
    if (clean) pool.add(clean);
  }
  for (const field of tpl.headerFields ?? []) {
    const clean = field.key.trim().toUpperCase();
    if (clean) pool.add(clean);
  }
  for (const cell of tpl.headerGrid?.cells ?? []) {
    if (!cell.empty && cell.key) {
      const clean = cell.key.trim().toUpperCase();
      if (clean) pool.add(clean);
    }
  }
  for (const sec of tpl.sections ?? []) {
    for (const row of sec.rows ?? []) {
      const clean = row.token.trim().toUpperCase();
      if (clean) pool.add(clean);
    }
    for (const charge of sec.charges ?? []) {
      const clean = charge.token.trim().toUpperCase();
      if (clean) pool.add(clean);
    }
    if (sec.subtotal?.token) {
      const clean = sec.subtotal.token.trim().toUpperCase();
      if (clean) pool.add(clean);
    }
  }
  if (tpl.grandTotal?.token) {
    const clean = tpl.grandTotal.token.trim().toUpperCase();
    if (clean) pool.add(clean);
  }
  return pool;
}

export function validateTemplateFormulas(
  tpl: InvoiceTemplate
): Array<{ field: string; message: string }> {
  const pool = collectValidTokenPool(tpl);
  const engine = new DAGFormulaEngine(tpl);
  engine.buildGraph();

  const details: Array<{ field: string; message: string }> = [];
  const checkEq = (field: string, token: string, equation: string) => {
    const refs = engine.extractReferences(equation);
    for (const ref of refs) {
      if (!pool.has(ref)) {
        details.push({
          field,
          message: `Unknown token "${ref}" in formula; token must exist in the token pool`,
        });
      }
    }
    if (token) {
      const cycle = engine.detectCycle(token, equation);
      if (cycle) {
        details.push({ field, message: cycle });
      }
    }
  };

  (tpl.sections ?? []).forEach((sec, sIdx) => {
    (sec.rows ?? []).forEach((row, rIdx) => {
      checkEq(`sections.${sIdx}.rows.${rIdx}.equation`, row.token, row.equation);
    });
    (sec.charges ?? []).forEach((charge, cIdx) => {
      checkEq(`sections.${sIdx}.charges.${cIdx}.equation`, charge.token, charge.equation);
    });
    if (sec.subtotal) {
      checkEq(`sections.${sIdx}.subtotal.equation`, sec.subtotal.token, sec.subtotal.equation);
    }
  });
  if (tpl.grandTotal) {
    checkEq("grandTotal.equation", tpl.grandTotal.token, tpl.grandTotal.equation);
  }

  return details;
}

export function ensureSingleDefaultForOffice(
  db: DataStore,
  officeId: string,
  preferredId?: string
): void {
  const active = db
    .getInvoiceTemplates(officeId)
    .filter((t) => t.status !== "Archived");
  if (active.length === 0) {
    for (const tpl of db.getInvoiceTemplates(officeId)) {
      if (tpl.isDefault) db.updateInvoiceTemplate(tpl.id, { isDefault: false });
    }
    return;
  }

  const target =
    (preferredId ? active.find((t) => t.id === preferredId) : undefined) ??
    active.find((t) => t.isDefault) ??
    active[0];

  db.setDefaultInvoiceTemplate(officeId, target.id);
}

export function resolveInvoiceTemplate(
  db: DataStore,
  params: Record<string, unknown>
):
  | { officeId: string; template: InvoiceTemplate; state: OfficeMockState }
  | { response: Response } {
  const officeRes = resolveOffice(db, params);
  if ("response" in officeRes) return { response: officeRes.response };

  const parsedParams = OfficeInvoiceTemplateRouteParamsSchema.safeParse({
    officeId: params.officeId,
    templateId: params.templateId,
  });
  if (!parsedParams.success) return { response: validationErrorResponse(parsedParams.error) };

  const template = db
    .getInvoiceTemplates(officeRes.state.officeId)
    .find((t) => t.id.toLowerCase() === parsedParams.data.templateId.toLowerCase());
  if (!template) {
    return {
      response: errorResponse(404, CODES.invoiceTemplateNotFound, "Invoice template not found"),
    };
  }

  return { officeId: officeRes.state.officeId, template, state: officeRes.state };
}
