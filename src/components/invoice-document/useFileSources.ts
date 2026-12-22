"use client";

import { useMemo } from "react";
import { useExpenseCategories, useSetupFieldDefinitions } from "@/api";
import { useSetupCan } from "@/components/providers/useSetupCan";
import type { ExpenseCategoryOption, FileFieldOption } from "./types";

/**
 * What a `file` document can read besides the built-in file fields: the office's file custom
 * fields, and its expense categories for someone who may list them. Empty when `enabled` is off.
 */
export function useFileSources(tenantId: string, officeId: string, enabled: boolean) {
  // The builder also opens on the platform pages, where the office's keys and routes don't apply.
  const canReadCategories = useSetupCan("office.expense_category.read", "read", tenantId, officeId);
  const definitions = useSetupFieldDefinitions(enabled ? tenantId : "", officeId, "file");
  const categories = useExpenseCategories(tenantId, officeId, {
    enabled: enabled && canReadCategories,
  });

  const fileFields = useMemo<FileFieldOption[]>(
    () =>
      (definitions.data ?? [])
        .filter((field) => !field.retiredAt)
        .map((field) => ({ key: field.key, label: field.label, numeric: field.type === "number" })),
    [definitions.data],
  );
  const expenseCategories = useMemo<ExpenseCategoryOption[]>(
    () =>
      enabled
        ? (categories.data?.items ?? []).map((c) => ({
            token: c.token,
            name: c.status === "archived" ? `${c.name} (archived)` : c.name,
          }))
        : [],
    [enabled, categories.data],
  );

  // Stable while nothing changes, so it can be spread into memoized editor values.
  const sources = useMemo(
    () => ({ fileFields, expenseCategories }),
    [fileFields, expenseCategories],
  );
  return {
    sources,
    status: {
      loading: definitions.isLoading || categories.isLoading,
      error: enabled ? (definitions.error ?? categories.error) : null,
      onRetry: () => {
        void definitions.refetch();
        if (canReadCategories) void categories.refetch();
      },
    },
  };
}
