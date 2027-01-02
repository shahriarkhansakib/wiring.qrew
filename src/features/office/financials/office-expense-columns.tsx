"use client";

import React from "react";
import { Badge, Button, type DataTableColumn, type ServerTableSpec } from "@/components/ui";
import type { CurrencyCode, ExpenseDto, ListExpensesQuery } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import styles from "../office-views.module.css";

const shortId = (id: string) => id.slice(0, 8);

/** What `GET /expenses` sorts and filters by, per column. */
export const EXPENSE_LIST: ServerTableSpec<ListExpensesQuery> = {
  sort: {
    number: "number",
    categoryName: "category",
    spentOn: "spentOn",
    amountMinor: "amount",
    status: "status",
  },
  filters: {
    categoryName: (categoryId) => ({ categoryId }),
    spentOn: (day) => ({ from: day, to: day }),
    fileId: (fileId) => ({ fileId }),
    clientId: (clientId) => ({ clientId }),
    amountMinor: (amount) => ({ minAmountMinor: Number(amount), maxAmountMinor: Number(amount) }),
    status: (status) => ({ status: status as ExpenseDto["status"] }),
  },
};

export function buildExpenseColumns({
  officeCurrency,
  fileLabelById,
  clientNameById,
  canVoid,
  isVoidPending,
  onVoid,
  onReceipts,
  canReadReceipts,
}: {
  officeCurrency: CurrencyCode | undefined;
  fileLabelById: ReadonlyMap<string, string>;
  clientNameById: ReadonlyMap<string, string>;
  canVoid: boolean;
  isVoidPending: boolean;
  onVoid: (row: ExpenseDto) => void;
  /** Absent when the viewer can neither read nor attach receipts. */
  onReceipts?: (row: ExpenseDto) => void;
  canReadReceipts: boolean;
}): DataTableColumn<ExpenseDto>[] {
  const fileName = (id: string) => fileLabelById.get(id.toLowerCase()) ?? shortId(id);
  const clientName = (id: string) => clientNameById.get(id.toLowerCase()) ?? shortId(id);

  return [
    {
      key: "number",
      header: "Number",
      noWrap: true,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.number)}</span>,
    },
    {
      key: "categoryName",
      header: "Category",
      cellFilter: (row) => ({ value: row.categoryId, label: row.categoryName }),
      render: (row) => (
        <div>
          <div>{row.categoryName}</div>
          <Badge variant="mono">{`EXP_${row.categoryToken}`}</Badge>
        </div>
      ),
    },
    {
      key: "spentOn",
      header: "Spent On",
      noWrap: true,
      cellFilter: (row) => ({ value: row.spentOn, label: row.spentOn }),
      render: (row) => <span className={styles.mono}>{row.spentOn}</span>,
    },
    {
      key: "description",
      header: "Description",
      render: (row, ctx) => (
        <div>
          <div>{ctx.highlight(row.description)}</div>
          {row.status === "voided" && row.voidReason ? (
            <div className={styles.muted}>Voided: &ldquo;{row.voidReason}&rdquo;</div>
          ) : null}
        </div>
      ),
    },
    {
      key: "fileId",
      header: "File",
      cellFilter: (row) => (row.fileId ? { value: row.fileId, label: fileName(row.fileId) } : null),
      render: (row) => (row.fileId ? fileName(row.fileId) : "—"),
    },
    {
      key: "clientId",
      header: "Client",
      cellFilter: (row) =>
        row.clientId ? { value: row.clientId, label: clientName(row.clientId) } : null,
      render: (row, ctx) => (row.clientId ? ctx.highlight(clientName(row.clientId)) : "—"),
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      noWrap: true,
      cellFilter: (row) => ({
        value: String(row.amountMinor),
        label: formatMoneyOrNeutral(row.amountMinor, officeCurrency),
      }),
      render: (row) => formatMoneyOrNeutral(row.amountMinor, officeCurrency),
    },
    {
      key: "status",
      header: "Status",
      cellFilter: (row) => ({ value: row.status, label: row.status }),
      render: (row) => (
        <Badge variant={row.status === "recorded" ? "success" : "neutral"}>{row.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          {/* A voided expense takes no new files, so it needs the right to read them. */}
          {onReceipts && (canReadReceipts || row.status === "recorded") ? (
            <Button size="sm" variant="ghost" onClick={() => onReceipts(row)}>
              Receipts
            </Button>
          ) : null}
          {row.status === "recorded" && canVoid ? (
            <Button
              size="sm"
              variant="danger-soft"
              disabled={isVoidPending}
              onClick={() => onVoid(row)}
            >
              Void
            </Button>
          ) : row.status === "voided" ? (
            <span className={styles.muted}>Reversed</span>
          ) : null}
        </div>
      ),
    },
  ];
}
