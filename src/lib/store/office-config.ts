import {
  createDefaultOfficeWorkspaceConfig,
  resolveOfficeWorkspaceConfig,
  type OfficePageConfig,
  type OfficePageId,
  type OfficeWorkspaceConfig,
} from "../office-sections-config";
import { terms } from "../terms";
import type {
  InvoiceTemplate,
  OfficeConfig,
  OperationalFile,
  PremadeDeliverable,
} from "../types/office-config";
import { uuidV7 } from "../uuid-v7";
import type { StoreContext } from "./context";

export function getOfficeConfig(ctx: StoreContext, officeId: string, _version?: number): OfficeConfig {
  void _version;
  if (!ctx.data.officeConfigs) ctx.data.officeConfigs = {};
  if (ctx.data.officeConfigs[officeId]) {
    return { ...ctx.data.officeConfigs[officeId] };
  }
  const office = ctx.getOfficeById(officeId);
  const officeName = office ? office.name : terms.Office;
  return {
    code: officeName.slice(0, 3).toUpperCase() + "-01",
    tier: `Standard ${terms.Office}`,
    floorArea: "5,000 sq ft",
    maxOccupancy: 50,
    operatingHours: "09:00 - 18:00 (Standard Shift)",
    primaryContact: "+880 31 000000",
    emergencyContact: "+880 31 999999",
    shifts: ["Standard Day (09:00 - 18:00)"],
    checkInGrace: "15 mins",
    accessControlMode: "Smart Card RFID",
  };
}

export function saveOfficeConfig(
  ctx: StoreContext,
  officeId: string,
  specs: Partial<OfficeConfig>,
): OfficeConfig {
  if (!ctx.data.officeConfigs) ctx.data.officeConfigs = {};
  ctx.data.officeConfigs[officeId] = {
    ...getOfficeConfig(ctx, officeId),
    ...specs,
  };

  const office = ctx.getOfficeById(officeId);
  const officeName = office ? office.name : officeId;
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UPDATE_CONFIG",
    "Office Facility",
    officeId,
    `Updated facility specifications and operational parameters for "${officeName}"`,
  );

  ctx.save();
  return ctx.data.officeConfigs[officeId];
}

export function getOfficeWorkspaceConfig(
  ctx: StoreContext,
  officeId: string,
  _version?: number,
): OfficeWorkspaceConfig {
  const cfg = getOfficeConfig(ctx, officeId, _version);
  return resolveOfficeWorkspaceConfig(officeId, cfg.workspaceConfig);
}

export function saveOfficeWorkspaceConfig(
  ctx: StoreContext,
  officeId: string,
  patch: Partial<OfficeWorkspaceConfig> | ((current: OfficeWorkspaceConfig) => OfficeWorkspaceConfig),
): OfficeWorkspaceConfig {
  const current = getOfficeWorkspaceConfig(ctx, officeId);
  const nextRaw =
    typeof patch === "function"
      ? patch(ctx.clone(current))
      : {
          ...current,
          ...patch,
          pages: patch.pages ? { ...current.pages, ...patch.pages } : current.pages,
        };
  const next = resolveOfficeWorkspaceConfig(officeId, nextRaw);
  saveOfficeConfig(ctx, officeId, { workspaceConfig: next });
  return next;
}

export function saveOfficePageConfig(
  ctx: StoreContext,
  officeId: string,
  pageId: OfficePageId,
  patch: Partial<OfficePageConfig> | ((current: OfficePageConfig) => OfficePageConfig),
): OfficeWorkspaceConfig {
  return saveOfficeWorkspaceConfig(ctx, officeId, (current) => {
    const prevPage = current.pages[pageId];
    const updatedPage =
      typeof patch === "function"
        ? patch(ctx.clone(prevPage))
        : {
            ...prevPage,
            ...patch,
            id: pageId,
            actions: patch.actions ? { ...prevPage.actions, ...patch.actions } : prevPage.actions,
            lists: patch.lists ? { ...prevPage.lists, ...patch.lists } : prevPage.lists,
          };
    return {
      ...current,
      pages: {
        ...current.pages,
        [pageId]: updatedPage,
      },
    };
  });
}

export function resetOfficeWorkspaceConfig(
  ctx: StoreContext,
  officeId: string,
  pageId?: OfficePageId,
): OfficeWorkspaceConfig {
  const defaults = createDefaultOfficeWorkspaceConfig(officeId);
  if (!pageId) {
    return saveOfficeWorkspaceConfig(ctx, officeId, defaults);
  }
  return saveOfficeWorkspaceConfig(ctx, officeId, (current) => ({
    ...current,
    pages: {
      ...current.pages,
      [pageId]: defaults.pages[pageId],
    },
  }));
}

export function getOperationalFiles(
  ctx: StoreContext,
  officeId: string | null = null,
  type: string | null = null,
): OperationalFile[] {
  if (!ctx.data.operationalFiles) ctx.data.operationalFiles = [];
  return ctx.data.operationalFiles.filter((f) => {
    const matchOffice = !officeId || f.officeId === officeId;
    const matchType = !type || type === "all" || f.type === type;
    return matchOffice && matchType;
  });
}

export function getOperationalFileById(ctx: StoreContext, fileId: string): OperationalFile | null {
  if (!ctx.data.operationalFiles) ctx.data.operationalFiles = [];
  return ctx.data.operationalFiles.find((f) => f.id === fileId) || null;
}

export function getPremadeDeliverables(ctx: StoreContext): PremadeDeliverable[] {
  if (!ctx.data.premadeDeliverables) ctx.data.premadeDeliverables = [];
  return ctx.clone(ctx.data.premadeDeliverables);
}

export function getInvoiceTemplates(ctx: StoreContext, officeId: string | null = null): InvoiceTemplate[] {
  if (!ctx.data.invoiceTemplates) ctx.data.invoiceTemplates = [];
  const list = officeId
    ? ctx.data.invoiceTemplates.filter((t) => t.officeId === officeId)
    : ctx.data.invoiceTemplates;
  return ctx.clone(list);
}

export function getInvoiceTemplateById(ctx: StoreContext, templateId: string): InvoiceTemplate | null {
  if (!ctx.data.invoiceTemplates) ctx.data.invoiceTemplates = [];
  const found = ctx.data.invoiceTemplates.find((t) => t.id === templateId);
  return found ? ctx.clone(found) : null;
}

export function createInvoiceTemplate(
  ctx: StoreContext,
  officeId: string,
  templateData: Partial<InvoiceTemplate>,
): InvoiceTemplate {
  if (!ctx.data.invoiceTemplates) ctx.data.invoiceTemplates = [];
  const office = ctx.getOfficeById(officeId);
  if (!office) throw new Error("Office not found");
  const tenantId = office.tenantId;
  const id = uuidV7();

  const count = ctx.data.invoiceTemplates.filter((t) => t.officeId === officeId).length + 1;
  const prefix = office.name.substring(0, 3).toUpperCase();
  const code = templateData.code || `SST-${prefix}-INV-${String(count).padStart(2, "0")}`;

  if (templateData.isDefault) {
    ctx.data.invoiceTemplates.forEach((t) => {
      if (t.officeId === officeId) t.isDefault = false;
    });
  }

  const newTemplate: InvoiceTemplate = {
    id,
    officeId,
    tenantId,
    name: templateData.name || "Untitled Invoice Template",
    type: templateData.type,
    description: templateData.description,
    code,
    tag: templateData.tag,
    status: templateData.status || "Active",
    isDefault: Boolean(templateData.isDefault),
    currency: templateData.currency || "USD",
    currencySymbol: templateData.currencySymbol || "$",
    clientName: templateData.clientName || "",
    clientCode: templateData.clientCode || "",
    billingTerms: templateData.billingTerms || "Net 30",
    sourceFileId: templateData.sourceFileId ?? null,
    sourceFileType: templateData.sourceFileType ?? null,
    createdAt: new Date().toISOString().split("T")[0],
    updatedAt: new Date().toISOString().split("T")[0],
    headerFields: templateData.headerFields ? ctx.clone(templateData.headerFields) : undefined,
    headerGrid: templateData.headerGrid ? ctx.clone(templateData.headerGrid) : undefined,
    globalConstants: templateData.globalConstants || {
      BASE_VAT: 0.15,
      PORT_SURCHARGE: 0.05,
      DOLLAR_RATE: 120.5,
    },
    localConstants: templateData.localConstants || { SETUP_FEE: 250.0 },
    sections: templateData.sections || [
      {
        id: "sec_1",
        title: "Section 1: General Deliverables",
        rows: [{ id: "r1", token: "ITEM_1", name: "Primary Operational Service", equation: "1000.00" }],
        subtotal: { token: "SEC1_TOTAL", label: "Section Total", equation: "= ITEM_1" },
      },
    ],
    grandTotal: templateData.grandTotal || {
      token: "GRAND_TOTAL",
      label: "*** GRAND TOTAL (Balance Due)",
      equation: "= SEC1_TOTAL * (1 + BASE_VAT)",
    },
  };

  ctx.data.invoiceTemplates.unshift(newTemplate);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE_TEMPLATE",
    "Invoice Template",
    newTemplate.id,
    `Created invoice template "${newTemplate.name}" (${newTemplate.code}) for office ${office ? office.name : officeId}`,
  );
  ctx.save();
  return ctx.clone(newTemplate);
}

export function updateInvoiceTemplate(
  ctx: StoreContext,
  id: string,
  templateData: Partial<InvoiceTemplate>,
): InvoiceTemplate {
  if (!ctx.data.invoiceTemplates) ctx.data.invoiceTemplates = [];
  const idx = ctx.data.invoiceTemplates.findIndex((t) => t.id === id);
  if (idx === -1) throw new Error(`Invoice template ${id} not found.`);

  const existing = ctx.data.invoiceTemplates[idx];
  const officeId = existing.officeId;

  if (templateData.isDefault && !existing.isDefault) {
    ctx.data.invoiceTemplates.forEach((t) => {
      if (t.officeId === officeId && t.id !== id) t.isDefault = false;
    });
  }

  const updated: InvoiceTemplate = {
    ...existing,
    ...templateData,
    id,
    officeId,
    updatedAt: new Date().toISOString().split("T")[0],
  };

  ctx.data.invoiceTemplates[idx] = updated;
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UPDATE_TEMPLATE",
    "Invoice Template",
    id,
    `Updated invoice template "${updated.name}" (${updated.code})`,
  );
  ctx.save();
  return ctx.clone(updated);
}

export function duplicateInvoiceTemplate(ctx: StoreContext, id: string): InvoiceTemplate {
  const original = getInvoiceTemplateById(ctx, id);
  if (!original) throw new Error(`Invoice template ${id} not found.`);

  const count = ctx.data.invoiceTemplates.filter((t) => t.officeId === original.officeId).length + 1;
  const clonedData = ctx.clone(original);
  clonedData.name = `${original.name} (Copy)`;
  clonedData.code = `${original.code}-CPY${count}`;
  clonedData.isDefault = false;

  return createInvoiceTemplate(ctx, original.officeId, clonedData);
}

export function deleteInvoiceTemplate(ctx: StoreContext, id: string): boolean {
  if (!ctx.data.invoiceTemplates) return false;
  const idx = ctx.data.invoiceTemplates.findIndex((t) => t.id === id);
  if (idx === -1) return false;

  const removed = ctx.data.invoiceTemplates.splice(idx, 1)[0];
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE_TEMPLATE",
    "Invoice Template",
    id,
    `Deleted invoice template "${removed.name}" (${removed.code})`,
  );
  ctx.save();
  return true;
}

export function archiveInvoiceTemplate(ctx: StoreContext, id: string): InvoiceTemplate {
  const updated = updateInvoiceTemplate(ctx, id, { status: "Archived" });
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "ARCHIVE_TEMPLATE",
    "Invoice Template",
    id,
    `Archived invoice template "${updated.name}" (${updated.code})`,
  );
  return updated;
}

export function unarchiveInvoiceTemplate(ctx: StoreContext, id: string): InvoiceTemplate {
  const updated = updateInvoiceTemplate(ctx, id, { status: "Active" });
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UNARCHIVE_TEMPLATE",
    "Invoice Template",
    id,
    `Restored invoice template "${updated.name}" (${updated.code}) to active status`,
  );
  return updated;
}

export function setDefaultInvoiceTemplate(ctx: StoreContext, officeId: string, id: string): void {
  if (!ctx.data.invoiceTemplates) return;
  ctx.data.invoiceTemplates.forEach((t) => {
    if (t.officeId === officeId) {
      t.isDefault = t.id === id;
    }
  });
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "SET_DEFAULT_TEMPLATE",
    "Invoice Template",
    id,
    `Set invoice template ${id} as default for office ${officeId}`,
  );
  ctx.save();
}
