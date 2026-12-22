"use client";

import { useMemo } from "react";
import { useCan } from "@/components/providers/AccessProvider";
import type { InvoiceKind } from "@/contracts/qrew1/invoices";

/** What the person may do with invoices in this office. */
export function useInvoiceAccess(tenantId: string, officeId: string) {
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId],
  );
  const file = {
    create: useCan("office.invoice.file.create", scope).allowed,
    update: useCan("office.invoice.file.update", scope).allowed,
    issue: useCan("office.invoice.file.issue", scope).allowed,
    voidInvoice: useCan("office.invoice.file.void", scope).allowed,
    reviseValues: useCan("office.invoice.file.revise.values", scope).allowed,
    reviseStructure: useCan("office.invoice.file.revise.structure", scope).allowed,
  };
  return {
    /** The keys of `file` invoices; the flat ones below are those of `general` invoices. */
    file,
    readFiles: useCan("office.ops.file.read", scope, { requiredModule: "ops_files" }).allowed,
    read: useCan("office.invoice.read", scope).allowed,
    create: useCan("office.invoice.general.create", scope).allowed,
    update: useCan("office.invoice.general.update", scope).allowed,
    issue: useCan("office.invoice.general.issue", scope).allowed,
    voidInvoice: useCan("office.invoice.general.void", scope).allowed,
    reviseValues: useCan("office.invoice.general.revise.values", scope).allowed,
    reviseStructure: useCan("office.invoice.general.revise.structure", scope).allowed,
    exportPdf: useCan("office.invoice.export", scope).allowed,
    rowsReserved: useCan("office.invoice.rows.reserved", scope).allowed,
    rowsCustom: useCan("office.invoice.rows.custom", scope).allowed,
    rowsArrange: useCan("office.invoice.rows.arrange", scope).allowed,
    formulas: useCan("office.invoice.structure.formulas", scope).allowed,
    sections: useCan("office.invoice.structure.sections", scope).allowed,
    columns: useCan("office.invoice.structure.columns", scope).allowed,
    readTemplates: useCan("office.invoice_template.read", scope).allowed,
    clients: useCan("office.client.read", scope, { requiredModule: "clients" }).allowed,
    readMembers: useCan("office.member.read", scope).allowed,
    readLedger: useCan("office.finance.ledger.read", scope, { requiredModule: "finances" }).allowed,
  };
}

export type InvoiceAccess = ReturnType<typeof useInvoiceAccess>;

/** The access to one invoice: create, edit, issue, void and revise follow its kind. */
export function accessForKind(access: InvoiceAccess, kind: InvoiceKind): InvoiceAccess {
  return kind === "file" ? { ...access, ...access.file } : access;
}
