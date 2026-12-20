"use client";

import React, { useMemo } from "react";
import { API_MODE, useOfficeEffectiveLabels, useTenantLabels } from "@/api";
import { DEFAULT_MODULE_LABELS } from "@/lib/module-labels";
import {
  DEFAULT_EFFECTIVE_LABELS_CONTEXT,
  TermsContext,
  useEffectiveLabels,
  useModuleLabel,
  useTerms,
  type EffectiveLabelsContextValue,
} from "@/lib/terms-context";
import { buildTerms } from "@/lib/terms-core";
import type { WorkspaceId } from "@/lib/types";

export { useEffectiveLabels, useModuleLabel, useTerms, type EffectiveLabelsContextValue };

const TENANT_OR_OFFICE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "tenant",
  "tenant-super-admin",
  "office",
  "office-admin",
  "office-config",
  "department",
  "member",
]);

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
  const isMockOrHybrid = API_MODE !== "http";
  const inTenantOrOffice = Boolean(workspace && TENANT_OR_OFFICE_WORKSPACES.has(workspace));
  const shouldFetchOffice = isMockOrHybrid && inTenantOrOffice && Boolean(tenantId && officeId);
  const shouldFetchTenant =
    isMockOrHybrid && inTenantOrOffice && Boolean(tenantId) && !officeId;

  const officeLabelsQuery = useOfficeEffectiveLabels(
    shouldFetchOffice ? tenantId! : "",
    shouldFetchOffice ? officeId! : "",
    "office",
    { enabled: shouldFetchOffice }
  );

  const tenantLabelsQuery = useTenantLabels(
    shouldFetchTenant ? tenantId! : "",
    "tenant",
    { enabled: shouldFetchTenant }
  );

  const value = useMemo<EffectiveLabelsContextValue>(() => {
    if (shouldFetchOffice && officeLabelsQuery.data) {
      return {
        dictionary: buildTerms(officeLabelsQuery.data.tenantLabels),
        moduleLabels: officeLabelsQuery.data.moduleLabels,
        effectiveLabelsDto: officeLabelsQuery.data,
      };
    }
    if (shouldFetchTenant && tenantLabelsQuery.data) {
      return {
        dictionary: buildTerms(tenantLabelsQuery.data.effectiveLabels),
        moduleLabels: DEFAULT_MODULE_LABELS,
        effectiveLabelsDto: null,
      };
    }
    return DEFAULT_EFFECTIVE_LABELS_CONTEXT;
  }, [shouldFetchOffice, officeLabelsQuery.data, shouldFetchTenant, tenantLabelsQuery.data]);

  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>;
}
