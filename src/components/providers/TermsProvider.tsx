"use client";

import React, { useMemo } from "react";
import { API_MODE, useOfficeEffectiveLabels, useTenantVocabulary } from "@/api";
import { MODULE_LABEL_DEFAULTS } from "@/contracts";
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
  const shouldFetchOfficeLabels =
    isMockOrHybrid && inTenantOrOffice && Boolean(tenantId && officeId);
  const shouldFetchTenantTerms = isMockOrHybrid && inTenantOrOffice && Boolean(tenantId);

  const officeLabelsQuery = useOfficeEffectiveLabels(
    shouldFetchOfficeLabels ? tenantId! : "",
    shouldFetchOfficeLabels ? officeId! : "",
    { enabled: shouldFetchOfficeLabels }
  );

  const tenantTermsQuery = useTenantVocabulary(
    shouldFetchTenantTerms ? tenantId! : "",
    "tenant",
    { enabled: shouldFetchTenantTerms }
  );

  const value = useMemo<EffectiveLabelsContextValue>(() => {
    const dictionary =
      shouldFetchTenantTerms && tenantTermsQuery.data
        ? buildTerms(tenantTermsQuery.data.effectiveTerms)
        : DEFAULT_EFFECTIVE_LABELS_CONTEXT.dictionary;

    const moduleLabels =
      shouldFetchOfficeLabels && officeLabelsQuery.data
        ? officeLabelsQuery.data.labels
        : MODULE_LABEL_DEFAULTS;

    return {
      dictionary,
      moduleLabels,
      effectiveLabelsDto: shouldFetchOfficeLabels ? (officeLabelsQuery.data ?? null) : null,
    };
  }, [
    shouldFetchOfficeLabels,
    officeLabelsQuery.data,
    shouldFetchTenantTerms,
    tenantTermsQuery.data,
  ]);

  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>;
}
