import {
  createDefaultOfficeWorkspaceConfig,
  resolveOfficeWorkspaceConfig,
  type OfficePageConfig,
  type OfficePageId,
  type OfficeWorkspaceConfig,
} from "../office-sections-config";
import { terms } from "../terms";
import type {
  OfficeConfig,
  OperationalFile,
  PremadeDeliverable,
} from "../types/office-config";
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
