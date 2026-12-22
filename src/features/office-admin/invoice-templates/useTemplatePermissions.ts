"use client";

import { useMemo } from "react";
import { useCan } from "@/components/providers/AccessProvider";

/** What the person may do with templates, from the `office.invoice_template.*` keys. */
export function useTemplatePermissions(tenantId: string, officeId: string) {
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId],
  );
  const create = useCan("office.invoice_template.create", scope).allowed;
  const layout = useCan("office.invoice_template.layout", scope).allowed;
  const rows = useCan("office.invoice_template.rows", scope).allowed;
  const reservedItems = useCan("office.invoice_template.reserved_items", scope).allowed;
  const headerFields = useCan("office.invoice_template.header_fields", scope).allowed;
  const publish = useCan("office.invoice_template.publish", scope).allowed;
  const numbering = useCan("office.invoice_template.numbering", scope).allowed;
  const archive = useCan("office.invoice_template.archive", scope).allowed;

  return useMemo(
    () => ({ create, layout, rows, reservedItems, headerFields, publish, numbering, archive }),
    [create, layout, rows, reservedItems, headerFields, publish, numbering, archive],
  );
}

export type TemplatePermissions = ReturnType<typeof useTemplatePermissions>;
