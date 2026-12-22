"use client";

import { useMemo } from "react";
import { useSetupScope } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";

/** What the person may do with templates, from the `office.invoice_template.*` keys. */
export function useTemplatePermissions(tenantId: string, officeId: string) {
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId],
  );
  // The platform mirror has one key for every change (Qrew #141).
  const platform = useSetupScope() === "platform";
  const platformUpdate = useCan("platform.office.module.update", { type: "platform" }).allowed;
  const create = useCan("office.invoice_template.create", scope).allowed;
  const layout = useCan("office.invoice_template.layout", scope).allowed;
  const rows = useCan("office.invoice_template.rows", scope).allowed;
  const reservedItems = useCan("office.invoice_template.reserved_items", scope).allowed;
  const headerFields = useCan("office.invoice_template.header_fields", scope).allowed;
  const publish = useCan("office.invoice_template.publish", scope).allowed;
  const numbering = useCan("office.invoice_template.numbering", scope).allowed;
  const archive = useCan("office.invoice_template.archive", scope).allowed;

  return useMemo(() => {
    const own = { create, layout, rows, reservedItems, headerFields, publish, numbering, archive };
    if (!platform) return own;
    const all = platformUpdate;
    return {
      create: all,
      layout: all,
      rows: all,
      reservedItems: all,
      headerFields: all,
      publish: all,
      numbering: all,
      archive: all,
    };
  }, [
    platform,
    platformUpdate,
    create,
    layout,
    rows,
    reservedItems,
    headerFields,
    publish,
    numbering,
    archive,
  ]);
}

export type TemplatePermissions = ReturnType<typeof useTemplatePermissions>;
