"use client";

import React, { useState } from "react";
import {
  useCommerceOfficeSettings,
  useCreateOfficeRequisition,
  useOfficeFiles,
  useOfficeRequisitions,
  useOfficeSettings,
  useOfficeStaffs,
  useTransitionOfficeRequisition,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  SegmentedPills,
  type BadgeVariant,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, OfficeRequisitionDto, RequisitionStatus } from "@/contracts";
import { formatMoney, parseMajorInput } from "@/lib/money";
import {
  MoneyActionConfirmDialog,
  OfficeQueryErrorAlert,
  extractApiErrors,
  type MoneyConfirmState,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { CreateRequisitionModal, RejectRequisitionModal } from "./OfficeRequisitionModals";
import { useTerms } from "@/lib/terms";

const STATUS_BADGE: Record<RequisitionStatus, BadgeVariant> = {
  pending: "warning",
  approved: "info",
  disbursed: "success",
  rejected: "danger",
};

export function OfficeRequisitionsView({
  officeId,
  tenantId,
  currentActorUserId,
}: {
  officeId: string;
  tenantId?: string;
  currentActorUserId?: string;
}) {
  const terms = useTerms();
  const [statusFilter, setStatusFilter] = useState<"all" | RequisitionStatus>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<OfficeRequisitionDto | null>(null);
  const [disburseTarget, setDisburseTarget] = useState<OfficeRequisitionDto | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [fileId, setFileId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [amountError, setAmountError] = useState<string | null>(null);
  const [pendingTransition, setPendingTransition] = useState<{
    id: string;
    action: "approve" | "disburse" | "reject";
  } | null>(null);

  const reqQuery = useOfficeRequisitions(
    officeId,
    statusFilter === "all" ? {} : { status: statusFilter }
  );
  const commerceSettingsQuery = useCommerceOfficeSettings(tenantId ?? "", tenantId ? officeId : "");
  const legacySettingsQuery = useOfficeSettings(tenantId ? "" : officeId);
  const settingsQuery = tenantId ? commerceSettingsQuery : legacySettingsQuery;
  const staffsQuery = useOfficeStaffs(officeId);
  const filesQuery = useOfficeFiles(officeId, { lifecycleStatus: "active" });
  const createMutation = useCreateOfficeRequisition(officeId);
  const transitionMutation = useTransitionOfficeRequisition(officeId);

  const officeCurrency: CurrencyCode | undefined = settingsQuery.data?.currency;
  const currencyReady = Boolean(officeCurrency) && !settingsQuery.isError;
  const activeActorId =
    currentActorUserId ?? (staffsQuery.data?.items[1] ?? staffsQuery.data?.items[0])?.userId;

  const handleTransition = async (
    req: OfficeRequisitionDto,
    action: "approve" | "disburse" | "reject",
    reason?: string
  ) => {
    setActionError(null);
    setRowErrors((prev) => {
      if (!prev[req.id]) return prev;
      const next = { ...prev };
      delete next[req.id];
      return next;
    });
    setPendingTransition({ id: req.id, action });
    try {
      await transitionMutation.mutateAsync({
        requisitionId: req.id,
        body: action === "reject" ? { action, rejectionReason: reason } : { action },
      });
      if (action === "reject") {
        setRejectTarget(null);
        setRejectionReason("");
      }
      if (action === "disburse") {
        setDisburseTarget(null);
      }
    } catch (err) {
      const msg = extractApiErrors(err).formError ?? "Requisition transition failed.";
      setActionError(msg);
      setRowErrors((prev) => ({ ...prev, [req.id]: msg }));
    } finally {
      setPendingTransition(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!officeCurrency) return;
    setAmountError(null);
    const parsed = parseMajorInput(amountInput, officeCurrency);
    if (!parsed.ok || parsed.minor <= 0) {
      setAmountError("Enter a valid positive amount.");
      return;
    }
    try {
      await createMutation.mutateAsync({
        purpose: purpose.trim(),
        amountMinor: parsed.minor,
        fileId: fileId || null,
      });
      setPurpose("");
      setAmountInput("");
      setFileId("");
      setCreateOpen(false);
    } catch {
      // handled by createMutation.error
    }
  };

  const columns: DataTableColumn<OfficeRequisitionDto>[] = [
    {
      key: "requisitionNo",
      header: "Req #",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.requisitionNo,
      sortValue: (row) => row.requisitionNo,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.requisitionNo)}</span>,
    },
    {
      key: "requestedByName",
      header: "Requester",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.requestedByName,
      sortValue: (row) => row.requestedByName,
      render: (row, ctx) => ctx.highlight(row.requestedByName),
    },
    {
      key: "fileLabel",
      header: "File",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.fileLabel ?? "",
      sortValue: (row) => row.fileLabel ?? "",
      render: (row, ctx) => (row.fileLabel ? ctx.highlight(row.fileLabel) : "—"),
    },
    {
      key: "purpose",
      header: "Purpose",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.purpose,
      sortValue: (row) => row.purpose,
      render: (row, ctx) => (
        <div>
          <div>{ctx.highlight(row.purpose)}</div>
          {row.decidedByName ? (
            <div className={styles.muted}>
              Decided by {row.decidedByName}
              {row.rejectionReason ? ` — "${row.rejectionReason}"` : ""}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.amountMinor, row.currency),
      sortValue: (row) => row.amountMinor,
      render: (row, ctx) => ctx.highlight(formatMoney(row.amountMinor, row.currency)),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.status,
      sortValue: (row) => row.status,
      render: (row) => <Badge variant={STATUS_BADGE[row.status]}>{row.status}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => {
        const isOwnRequisition = Boolean(
          activeActorId && row.requestedByUserId.toLowerCase() === activeActorId.toLowerCase()
        );
        const rowBusy = pendingTransition?.id === row.id;
        const rowErr = rowErrors[row.id];

        return (
          <div className={styles.actionsCell}>
            <div className={styles.actionsRow}>
              {row.status === "pending" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={rowBusy && pendingTransition?.action === "approve"}
                  disabled={Boolean(pendingTransition) || isOwnRequisition}
                  title={
                    isOwnRequisition
                      ? "Requesters cannot approve their own requisition"
                      : "Approve requisition"
                  }
                  onClick={() => handleTransition(row, "approve")}
                >
                  Approve
                </Button>
              ) : null}
              {row.status === "approved" ? (
                <Button
                  size="sm"
                  variant="primary"
                  loading={rowBusy && pendingTransition?.action === "disburse"}
                  disabled={Boolean(pendingTransition)}
                  onClick={() => setDisburseTarget(row)}
                >
                  Disburse
                </Button>
              ) : null}
              {row.status === "pending" || row.status === "approved" ? (
                <Button
                  size="sm"
                  variant="danger-soft"
                  disabled={Boolean(pendingTransition)}
                  onClick={() => {
                    setRejectTarget(row);
                    setRejectionReason("");
                  }}
                >
                  Reject
                </Button>
              ) : null}
            </div>
            {rowErr ? <span className={styles.rowError}>{rowErr}</span> : null}
          </div>
        );
      },
    },
  ];

  const disburseConfirmState: MoneyConfirmState | null = disburseTarget
    ? {
        title: `Disburse ${disburseTarget.requisitionNo}`,
        description: `Disburse ${formatMoney(disburseTarget.amountMinor, disburseTarget.currency)} to ${disburseTarget.requestedByName}'s wallet? This creates a credit ledger entry.`,
        confirmLabel: "Confirm Disburse",
        variant: "default",
      }
    : null;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>Requisitions</h1>
            {officeCurrency ? <Badge variant="mono">{officeCurrency}</Badge> : null}
          </div>
          <p className={styles.subtitle}>
            Approve, reject, or disburse funds directly into staff wallets.
          </p>
        </div>
        <Button variant="primary" disabled={!currencyReady} onClick={() => setCreateOpen(true)}>
          New Requisition
        </Button>
      </div>

      {settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : null}

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={statusFilter}
          onChange={(v) => setStatusFilter(v as "all" | RequisitionStatus)}
          options={[
            { id: "all", label: "All" },
            { id: "pending", label: "Pending" },
            { id: "approved", label: "Approved" },
            { id: "disbursed", label: "Disbursed" },
            { id: "rejected", label: "Rejected" },
          ]}
        />
      </div>

      {actionError ? <Alert variant="danger" title="Action blocked" description={actionError} /> : null}

      {settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : reqQuery.isError ? (
        <OfficeQueryErrorAlert error={reqQuery.error} onRetry={() => reqQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel={`${terms.Office} requisitions`}
          enableToolbar
          searchPlaceholder="Search requisitions..."
          columns={columns}
          rows={reqQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={reqQuery.isPending || settingsQuery.isPending}
          emptyTitle="No requisitions"
          emptyDescription="Submit a requisition to request funds."
        />
      )}

      <CreateRequisitionModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={handleCreate}
        purpose={purpose}
        onPurposeChange={setPurpose}
        amountInput={amountInput}
        onAmountInputChange={setAmountInput}
        fileId={fileId}
        onFileIdChange={setFileId}
        files={filesQuery.data?.items ?? []}
        officeCurrency={officeCurrency}
        currencyReady={currencyReady}
        settingsError={settingsQuery.error}
        isSettingsError={settingsQuery.isError}
        onRetrySettings={() => void settingsQuery.refetch()}
        amountError={amountError}
        createError={createMutation.error}
        isPending={createMutation.isPending}
      />

      <RejectRequisitionModal
        target={rejectTarget}
        rejectionReason={rejectionReason}
        onReasonChange={setRejectionReason}
        onClose={() => setRejectTarget(null)}
        onConfirm={() =>
          rejectTarget && void handleTransition(rejectTarget, "reject", rejectionReason.trim())
        }
        isPending={pendingTransition?.action === "reject"}
      />

      <MoneyActionConfirmDialog
        state={disburseConfirmState}
        loading={pendingTransition?.action === "disburse"}
        onClose={() => setDisburseTarget(null)}
        onConfirm={() => disburseTarget && void handleTransition(disburseTarget, "disburse")}
      />
    </div>
  );
}
