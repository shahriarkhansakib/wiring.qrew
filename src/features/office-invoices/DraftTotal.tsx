"use client";

import React, { useEffect } from "react";
import { useInvoice } from "@/api";
import { Badge } from "@/components/ui";
import type { InvoiceListItemDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import styles from "./OfficeInvoices.module.css";

interface DraftTotalProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceListItemDto;
}

/**
 * A draft that cannot be computed is listed with a total of 0, and the list does not say so.
 * Used only for drafts at 0, it reads the draft to tell the two apart.
 */
export function DraftTotal({ tenantId, officeId, invoice }: DraftTotalProps) {
  const { data: draft, refetch } = useInvoice(tenantId, officeId, invoice.id);
  // A copy kept from an earlier visit can be older than the list.
  const outdated = draft !== undefined && Date.parse(draft.updatedAt) < Date.parse(invoice.updatedAt);
  useEffect(() => {
    if (outdated) void refetch();
  }, [outdated, refetch]);

  if (draft?.status === "draft" && draft.computed === null) {
    return <Badge variant="danger">Has errors</Badge>;
  }
  return <span className={styles.mono}>{formatMoney(invoice.totalMinor, invoice.currency)}</span>;
}
