"use client";

import { useMemo } from "react";
import { useCan } from "@/components/providers/AccessProvider";

/** What the person may do with invoices in this office. */
export function useInvoiceAccess(tenantId: string, officeId: string) {
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId],
  );
  return {
    read: useCan("office.invoice.read", scope).allowed,
    create: useCan("office.invoice.general.create", scope).allowed,
    update: useCan("office.invoice.general.update", scope).allowed,
    rowsReserved: useCan("office.invoice.rows.reserved", scope).allowed,
    rowsCustom: useCan("office.invoice.rows.custom", scope).allowed,
    rowsArrange: useCan("office.invoice.rows.arrange", scope).allowed,
    formulas: useCan("office.invoice.structure.formulas", scope).allowed,
    sections: useCan("office.invoice.structure.sections", scope).allowed,
    columns: useCan("office.invoice.structure.columns", scope).allowed,
    readTemplates: useCan("office.invoice_template.read", scope).allowed,
    clients: useCan("office.client.read", scope, { requiredModule: "clients" }).allowed,
  };
}
