import type { UpdateInvoiceTemplateRequest } from "@/contracts";
import { DAGFormulaEngine } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate } from "@/lib/types";
import { cloneTemplate } from "./header-grid";

export interface SelectedCell {
  type: "row" | "charge" | "subtotal" | "grandTotal";
  sectionId?: string;
  rowId?: string;
  chargeId?: string;
}

export function toInvoiceTemplateUpdatePayload(
  tpl: InvoiceTemplate
): UpdateInvoiceTemplateRequest {
  return {
    name: tpl.name,
    type: tpl.type,
    description: tpl.description,
    code: tpl.code,
    tag: tpl.tag,
    status: tpl.status === "Archived" ? "Archived" : "Active",
    isDefault: tpl.isDefault,
    currency: tpl.currency,
    currencySymbol: tpl.currencySymbol,
    clientName: tpl.clientName,
    clientCode: tpl.clientCode,
    billingTerms: tpl.billingTerms,
    sourceFileId: tpl.sourceFileId,
    sourceFileType: tpl.sourceFileType,
    headerFields: tpl.headerFields,
    headerGrid: tpl.headerGrid,
    globalConstants: tpl.globalConstants,
    localConstants: tpl.localConstants,
    sections: tpl.sections,
    grandTotal: tpl.grandTotal,
  };
}

export function getSelectedCellMeta(
  activeTemplate: InvoiceTemplate | null,
  selectedCell: SelectedCell | null
): { tokenLabel: string; equation: string } {
  if (!activeTemplate || !selectedCell) {
    return { tokenLabel: "no cell selected", equation: "" };
  }
  const sec = (activeTemplate.sections || []).find((s) => s.id === selectedCell.sectionId);
  if (selectedCell.type === "row" && sec) {
    const row = (sec.rows || []).find((r) => r.id === selectedCell.rowId);
    if (row) return { tokenLabel: row.token || "ROW_TOKEN", equation: row.equation || "" };
  } else if (selectedCell.type === "charge" && sec) {
    const charge = (sec.charges || []).find((c) => c.id === selectedCell.chargeId);
    if (charge) {
      return { tokenLabel: charge.token || "CHARGE_TOKEN", equation: charge.equation || "" };
    }
  } else if (selectedCell.type === "subtotal" && sec?.subtotal) {
    return {
      tokenLabel: sec.subtotal.token || "SECTION_TOTAL",
      equation: sec.subtotal.equation || "",
    };
  } else if (selectedCell.type === "grandTotal" && activeTemplate.grandTotal) {
    return {
      tokenLabel: activeTemplate.grandTotal.token || "TOTAL",
      equation: activeTemplate.grandTotal.equation || "",
    };
  }
  return { tokenLabel: "no cell selected", equation: "" };
}

export function applyCellFormulaUpdate(
  activeTemplate: InvoiceTemplate,
  selectedCell: SelectedCell,
  newEq: string
): { template?: InvoiceTemplate; error?: string } {
  const next = cloneTemplate(activeTemplate);
  const sec = (next.sections || []).find((s) => s.id === selectedCell.sectionId);
  const engine = new DAGFormulaEngine(next);
  engine.buildGraph();

  if (selectedCell.type === "row" && sec) {
    const row = (sec.rows || []).find((r) => r.id === selectedCell.rowId);
    if (row) {
      const cycle = engine.detectCycle(row.token, newEq);
      if (cycle) return { error: cycle };
      row.equation = newEq;
    }
  } else if (selectedCell.type === "charge" && sec) {
    const charge = (sec.charges || []).find((c) => c.id === selectedCell.chargeId);
    if (charge) {
      const cycle = engine.detectCycle(charge.token, newEq);
      if (cycle) return { error: cycle };
      charge.equation = newEq;
    }
  } else if (selectedCell.type === "subtotal" && sec?.subtotal) {
    const cycle = engine.detectCycle(sec.subtotal.token, newEq);
    if (cycle) return { error: cycle };
    sec.subtotal.equation = newEq;
  } else if (selectedCell.type === "grandTotal" && next.grandTotal) {
    const cycle = engine.detectCycle(next.grandTotal.token, newEq);
    if (cycle) return { error: cycle };
    next.grandTotal.equation = newEq;
  }
  return { template: next };
}

export function renameTokenInTemplate(
  activeTemplate: InvoiceTemplate,
  sectionId: string,
  rowId: string,
  currentToken: string,
  newToken: string
): { template?: InvoiceTemplate; error?: string } {
  const engine = new DAGFormulaEngine(activeTemplate);
  engine.buildGraph();
  if (engine.tokens.has(newToken)) {
    return { error: `Token "${newToken}" is already defined in this template.` };
  }

  const next = cloneTemplate(activeTemplate);
  const escaped = currentToken.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tokenReg = new RegExp(`\\b${escaped}\\b`, "g");
  const replaceToken = (eq?: string) => (eq ? eq.replace(tokenReg, newToken) : eq);

  for (const s of next.sections || []) {
    for (const r of s.rows || []) {
      if (s.id === sectionId && r.id === rowId) r.token = newToken;
      else if (r.equation) r.equation = replaceToken(r.equation) || r.equation;
    }
    for (const c of s.charges || []) {
      if (c.equation) c.equation = replaceToken(c.equation) || c.equation;
    }
    if (s.subtotal?.equation) {
      s.subtotal.equation = replaceToken(s.subtotal.equation) || s.subtotal.equation;
    }
  }
  if (next.grandTotal?.equation) {
    next.grandTotal.equation = replaceToken(next.grandTotal.equation) || next.grandTotal.equation;
  }
  return { template: next };
}

export function moveRowInTemplate(
  activeTemplate: InvoiceTemplate,
  draggedRow: { rowId: string; sectionId: string },
  targetSectionId: string,
  targetRowId: string
): InvoiceTemplate | null {
  if (draggedRow.rowId === targetRowId) return null;
  const next = cloneTemplate(activeTemplate);
  const srcSec = (next.sections || []).find((s) => s.id === draggedRow.sectionId);
  const tgtSec = (next.sections || []).find((s) => s.id === targetSectionId);
  if (!srcSec || !tgtSec) return null;

  const srcIdx = (srcSec.rows || []).findIndex((r) => r.id === draggedRow.rowId);
  if (srcIdx === -1) return null;

  const [moved] = srcSec.rows.splice(srcIdx, 1);
  const tgtIdx = (tgtSec.rows || []).findIndex((r) => r.id === targetRowId);
  if (tgtIdx === -1) tgtSec.rows.push(moved);
  else tgtSec.rows.splice(tgtIdx, 0, moved);

  if (srcSec.subtotal?.equation?.startsWith("=")) {
    srcSec.subtotal.equation =
      srcSec.rows.length > 0 ? `= ${srcSec.rows.map((r) => r.token).join(" + ")}` : "= 0";
  }
  if (tgtSec !== srcSec && tgtSec.subtotal?.equation?.startsWith("=")) {
    tgtSec.subtotal.equation =
      tgtSec.rows.length > 0 ? `= ${tgtSec.rows.map((r) => r.token).join(" + ")}` : "= 0";
  }
  return next;
}
