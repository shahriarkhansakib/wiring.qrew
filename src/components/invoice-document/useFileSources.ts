"use client";

import { useMemo } from "react";
import { useCommerceFieldDefinitions, useExpenseCategories } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import type { ExpenseCategoryOption, FileFieldOption } from "./types";

/**
 * What a `file` document can read besides the built-in file fields: the office's file custom
 * fields, and its expense categories for someone who may list them. Empty when `enabled` is off.
 */
export function useFileSources(tenantId: string, officeId: string, enabled: boolean) {
  const canReadCategories = useCan("office.expense_category.read", {
    type: "office",
    tenantId,
    officeId,
  }).allowed;
  const definitions = useCommerceFieldDefinitions(enabled ? tenantId : "", officeId, "file");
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

  return { fileFields, expenseCategories };
}
