"use client";

import React, { useMemo } from "react";
import { useOfficeEffectiveLabels, useTenantInterfaceLabels } from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { hasOfficeAccess } from "@/lib/access";
import {
  DEFAULT_EFFECTIVE_LABELS_CONTEXT,
  TermsContext,
  useEffectiveLabels,
  useModuleLabel,
  useTerms,
  type EffectiveLabelsContextValue,
} from "@/lib/terms-context";
import { buildTermsFromEffectiveTerms } from "@/lib/terms-core";
import type { WorkspaceId } from "@/lib/types";

export { useEffectiveLabels, useModuleLabel, useTerms, type EffectiveLabelsContextValue };

const TENANT_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "tenant",
  "tenant-super-admin",
]);

const OFFICE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "office",
  "office-admin",
  "office-config",
  "department",
  "member",
]);

const ASSIGNED_OFFICE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "office",
  "office-admin",
  "office-config",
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
  const inOfficeWorkspace = Boolean(workspace && OFFICE_WORKSPACES.has(workspace));
  const inTenantWorkspace = Boolean(workspace && TENANT_WORKSPACES.has(workspace));

  const { snapshot } = useAccess();
  // No office call for a person the office is closed to; the route shows why instead.
  const closed =
    Boolean(workspace && ASSIGNED_OFFICE_WORKSPACES.has(workspace)) &&
    !hasOfficeAccess(snapshot, officeId ?? "");
  const shouldFetchOfficeLabels = inOfficeWorkspace && Boolean(tenantId && officeId);
  const shouldFetchTenantLabels = inTenantWorkspace && Boolean(tenantId);

  const officeLabelsQuery = useOfficeEffectiveLabels(
    shouldFetchOfficeLabels ? tenantId! : "",
    shouldFetchOfficeLabels ? officeId! : "",
    { enabled: shouldFetchOfficeLabels && !closed }
  );

  const tenantLabelsQuery = useTenantInterfaceLabels(
    shouldFetchTenantLabels ? tenantId! : "",
    { enabled: shouldFetchTenantLabels }
  );

  const value = useMemo<EffectiveLabelsContextValue>(() => {
    if (shouldFetchOfficeLabels && officeLabelsQuery.data) {
      return {
        dictionary: buildTermsFromEffectiveTerms(officeLabelsQuery.data.terms),
        moduleLabels: officeLabelsQuery.data.labels,
        effectiveLabelsDto: officeLabelsQuery.data,
        tenantLabelsDto: null,
      };
    }

    if (shouldFetchTenantLabels && tenantLabelsQuery.data) {
      return {
        dictionary: buildTermsFromEffectiveTerms(tenantLabelsQuery.data.terms),
        moduleLabels: tenantLabelsQuery.data.labels,
        effectiveLabelsDto: null,
        tenantLabelsDto: tenantLabelsQuery.data,
      };
    }

    return DEFAULT_EFFECTIVE_LABELS_CONTEXT;
  }, [
    shouldFetchOfficeLabels,
    officeLabelsQuery.data,
    shouldFetchTenantLabels,
    tenantLabelsQuery.data,
  ]);

  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>;
}
