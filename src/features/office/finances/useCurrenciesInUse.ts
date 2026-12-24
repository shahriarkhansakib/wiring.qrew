"use client";

import { useMemo } from "react";
import { useFinanceSummary, useInvoiceTemplates } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { currencyChoices } from "./finances-helpers";

/**
 * The currencies a payment or an adjustment can be in, the office's first: those that already
 * have money, and those of the invoice templates, so an advance can come before the first bill.
 */
export function useCurrenciesInUse(
  tenantId: string,
  officeId: string,
  officeCurrency: string | null,
): readonly string[] {
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId],
  );
  const canReadMoney = useCan("office.finance.ledger.read", scope).allowed;
  const readTemplates = useCan("office.invoice_template.read", scope).allowed;
  const createInvoices = useCan("office.invoice.general.create", scope).allowed;
  const summary = useFinanceSummary(tenantId, officeId, { enabled: canReadMoney });
  const templates = useInvoiceTemplates(readTemplates || createInvoices ? tenantId : "", officeId);

  return useMemo(
    () =>
      currencyChoices(
        officeCurrency,
        summary.data?.byCurrency ?? [],
        (templates.data?.items ?? []).filter((t) => t.status === "active"),
      ),
    [officeCurrency, summary.data, templates.data],
  );
}
