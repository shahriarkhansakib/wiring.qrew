"use client";

import React, { useMemo } from "react";
import { useOfficeEffectiveLabels, useTenantInterfaceLabels } from "@/api";
import { MODULE_LABEL_DEFAULTS } from "@/contracts";
import {
  DEFAULT_EFFECTIVE_LABELS_CONTEXT,
  TermsContext,
  useEffectiveLabels,
  useModuleLabel,
  useTerms,
  type EffectiveLabelsContextValue,
} from "@/lib/terms-context";
import { buildStructureDictionary } from "@/lib/structure-terms";
import type { WorkspaceId } from "@/lib/types";

export { useEffectiveLabels, useModuleLabel, useTerms, type EffectiveLabelsContextValue };

/** Tenant interface: shows the tenant's own labels and structure words. */
const TENANT_INTERFACE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "tenant",
  "tenant-super-admin",
]);

/** Office interfaces: show the office's own labels and the tenant's structure words. */
const OFFICE_INTERFACE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "office",
  "office-admin",
  "office-config",
  "department",
  "member",
]);

/**
 * Supplies labels and structure words by interface. No layer inherits from another: an office
 * shows its own labels over the defaults, the tenant interface shows the tenant's labels over
 * the defaults. Platform and super-admin workspaces, and any failed request, keep the canonical
 * words.
 */
export function TermsProvider({
  workspace,
  tenantId,
  officeId,
  children,
}: {
  readonly workspace?: WorkspaceId;
  readonly tenantId?: string;
  readonly officeId?: string;
  readonly children: React.ReactNode;
}) {
  const inTenantInterface = Boolean(workspace && TENANT_INTERFACE_WORKSPACES.has(workspace));
  const inOfficeInterface = Boolean(workspace && OFFICE_INTERFACE_WORKSPACES.has(workspace));
  const shouldFetchTenantLabels = inTenantInterface && Boolean(tenantId);
  const shouldFetchOfficeLabels = inOfficeInterface && Boolean(tenantId && officeId);

  const tenantLabelsQuery = useTenantInterfaceLabels(shouldFetchTenantLabels ? tenantId! : "", {
    enabled: shouldFetchTenantLabels,
  });
  const officeLabelsQuery = useOfficeEffectiveLabels(
    shouldFetchOfficeLabels ? tenantId! : "",
    shouldFetchOfficeLabels ? officeId! : "",
    { enabled: shouldFetchOfficeLabels }
  );

  const tenantData = shouldFetchTenantLabels ? tenantLabelsQuery.data : undefined;
  const officeData = shouldFetchOfficeLabels ? officeLabelsQuery.data : undefined;

  const value = useMemo<EffectiveLabelsContextValue>(() => {
    const source = officeData ?? tenantData;
    return {
      dictionary: source
        ? buildStructureDictionary(source.terms)
        : DEFAULT_EFFECTIVE_LABELS_CONTEXT.dictionary,
      moduleLabels: source ? source.labels : MODULE_LABEL_DEFAULTS,
      effectiveLabelsDto: officeData ?? null,
    };
  }, [officeData, tenantData]);

  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>;
}
