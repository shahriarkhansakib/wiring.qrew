import { DAGFormulaEngine, sanitizeToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, OperationalFile, PremadeDeliverable } from "@/lib/types";
import {
  cloneTemplate,
  ensureHeaderGrid,
  nextTemplateItemId,
  syncGridToHeaderFields,
} from "./header-grid-core";

export function applyOperationalFileToTemplate(
  tpl: InvoiceTemplate,
  file: OperationalFile
): InvoiceTemplate {
  const next = cloneTemplate(tpl);
  const fieldValues: Record<string, string> = {
    NAME: `${file.title} Port Call`,
    STATUS: file.status || "Active",
    CLIENTID: file.clientName || "Apex Shipping Lines Ltd.",
    TERMINAL: file.terminal || "NCT Berth 4",
    VOYAGE_NO: file.voyageNo || "V-2026-08",
    PORT: file.portCall || "Chittagong Port",
    ARRIVAL: file.arrivalDate || "2026-11-20",
    NRT: String(file.nrt ?? 0),
    BERTHING: file.berthingDate || "2026-11-21",
    GRT: String(file.grt ?? 0),
    DEPARTURE: file.departureDate || "2026-11-25",
    NAME_OF_VESSEL: file.vesselName || file.title,
  };

  const grid = ensureHeaderGrid(next);
  for (const cell of grid.cells) {
    if (cell.empty) continue;
    const upper = (cell.key || "").trim().toUpperCase();
    if (fieldValues[upper] !== undefined) {
      cell.value = fieldValues[upper];
    }
  }

  next.sourceFileId = file.id;
  next.sourceFileType = file.type;
  syncGridToHeaderFields(next);
  return next;
}

export function insertPremadeDeliverableIntoSection(
  tpl: InvoiceTemplate,
  item: PremadeDeliverable,
  targetSectionId: string
): { template: InvoiceTemplate; sectionTitle: string } | null {
  const next = cloneTemplate(tpl);
  const sec = (next.sections || []).find((s) => s.id === targetSectionId);
  if (!sec) return null;

  const baseToken = sanitizeToken(item.token, "ITEM");
  const engine = new DAGFormulaEngine(next);
  engine.buildGraph();

  let token = baseToken;
  let counter = 1;
  while (engine.tokens.has(token)) {
    token = `${baseToken}_${counter++}`;
  }

  if (!sec.rows) sec.rows = [];
  sec.rows.push({
    id: nextTemplateItemId("r"),
    token,
    name: item.name,
    equation: item.equation || "0",
    editable: "EDITABLE",
    sl: sec.rows.length + 1,
  });

  if (sec.subtotal?.equation?.startsWith("=")) {
    sec.subtotal.equation = `= ${sec.rows.map((r) => r.token).join(" + ")}`;
  }

  return { template: next, sectionTitle: sec.title };
}
