"use client";

import React from "react";
import { Badge, Button, type DataTableColumn } from "@/components/ui";
import type { CurrencyCode, ExpenseDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import styles from "../office-views.module.css";

function shortId(id: string | null): string {
  return id ? id.slice(0, 8) : "—";
}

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
  return [
    {
      key: "number",
      header: "Number",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.number,
      sortValue: (row) => row.number,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.number)}</span>,
    },
    {
      key: "categoryName",
      header: "Category",
      sortable: true,
      filterable: true,
      filterValue: (row) => `${row.categoryName} EXP_${row.categoryToken}`,
      sortValue: (row) => row.categoryName,
      render: (row, ctx) => (
        <div className={styles.actionsRow}>
          <span>{ctx.highlight(row.categoryName)}</span>
          <Badge variant="mono">{`EXP_${row.categoryToken}`}</Badge>
        </div>
      ),
    },
    {
      key: "spentOn",
      header: "Spent On",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.spentOn,
      sortValue: (row) => row.spentOn,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.spentOn)}</span>,
    },
    {
      key: "description",
      header: "Description",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.description,
      sortValue: (row) => row.description,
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
      header: "File / Client",
      sortable: true,
      filterable: true,
      filterValue: (row) =>
        [
          row.fileId ? (fileLabelById.get(row.fileId.toLowerCase()) ?? row.fileId) : "",
          row.clientId ? (clientNameById.get(row.clientId.toLowerCase()) ?? row.clientId) : "",
        ].join(" "),
      sortValue: (row) => row.fileId ?? row.clientId ?? "",
      render: (row, ctx) => {
        const fileText = row.fileId
          ? (fileLabelById.get(row.fileId.toLowerCase()) ?? shortId(row.fileId))
          : null;
        const clientText = row.clientId
          ? (clientNameById.get(row.clientId.toLowerCase()) ?? shortId(row.clientId))
          : null;
        if (!fileText && !clientText) return "—";
        return (
          <div>
            {fileText ? <div>{ctx.highlight(fileText)}</div> : null}
            {clientText ? <div className={styles.muted}>{ctx.highlight(clientText)}</div> : null}
          </div>
        );
      },
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoneyOrNeutral(row.amountMinor, officeCurrency),
      sortValue: (row) => row.amountMinor,
      render: (row, ctx) => ctx.highlight(formatMoneyOrNeutral(row.amountMinor, officeCurrency)),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.status,
      sortValue: (row) => row.status,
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
