"use client";

import React, { useState } from "react";
import {
  useCreateOfficeRequisition,
  useOfficeFiles,
  useOfficeRequisitions,
  useOfficeSettings,
  useTransitionOfficeRequisition,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  Modal,
  SegmentedPills,
  Select,
  Textarea,
  type BadgeVariant,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, OfficeRequisitionDto, RequisitionStatus } from "@/contracts";
import { formatMoney, parseMajorInput } from "@/lib/money";
import { OfficeQueryErrorAlert, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";

const STATUS_BADGE: Record<RequisitionStatus, BadgeVariant> = {
  pending: "warning",
  approved: "info",
  disbursed: "success",
  rejected: "danger",
};

export function OfficeRequisitionsView({ officeId }: { officeId: string }) {
  const [statusFilter, setStatusFilter] = useState<"all" | RequisitionStatus>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<OfficeRequisitionDto | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [purpose, setPurpose] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [fileId, setFileId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);

  const reqQuery = useOfficeRequisitions(
    officeId,
    statusFilter === "all" ? {} : { status: statusFilter }
  );
  const settingsQuery = useOfficeSettings(officeId);
  const filesQuery = useOfficeFiles(officeId, { lifecycleStatus: "active" });
  const createMutation = useCreateOfficeRequisition(officeId);
  const transitionMutation = useTransitionOfficeRequisition(officeId);

  const officeCurrency: CurrencyCode = (settingsQuery.data?.currency ?? "USD") as CurrencyCode;

  const handleTransition = async (
    req: OfficeRequisitionDto,
    action: "approve" | "disburse" | "reject",
    reason?: string
  ) => {
    setActionError(null);
    try {
      await transitionMutation.mutateAsync({
        requisitionId: req.id,
        body: action === "reject" ? { action, rejectionReason: reason } : { action },
      });
      if (action === "reject") {
        setRejectTarget(null);
        setRejectionReason("");
      }
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Requisition transition failed.");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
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
      render: (row) => <span className={styles.mono}>{row.requisitionNo}</span>,
    },
    {
      key: "requestedByName",
      header: "Requester",
      render: (row) => row.requestedByName,
    },
    {
      key: "fileLabel",
      header: "File",
      render: (row) => row.fileLabel ?? "—",
    },
    {
      key: "purpose",
      header: "Purpose",
      render: (row) => (
        <div>
          <div>{row.purpose}</div>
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
      render: (row) => formatMoney(row.amountMinor, row.currency),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <Badge variant={STATUS_BADGE[row.status]}>{row.status}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <div className={styles.actionsRow}>
          {row.status === "pending" ? (
            <Button
              size="sm"
              variant="secondary"
              loading={transitionMutation.isPending}
              onClick={() => handleTransition(row, "approve")}
            >
              Approve
            </Button>
          ) : null}
          {row.status === "approved" ? (
            <Button
              size="sm"
              variant="primary"
              loading={transitionMutation.isPending}
              onClick={() => handleTransition(row, "disburse")}
            >
              Disburse
            </Button>
          ) : null}
          {row.status === "pending" || row.status === "approved" ? (
            <Button
              size="sm"
              variant="danger-soft"
              onClick={() => {
                setRejectTarget(row);
                setRejectionReason("");
              }}
            >
              Reject
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const createErr = extractApiErrors(createMutation.error);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Requisitions</h1>
          <p className={styles.subtitle}>
            Approve, reject, or disburse funds directly into staff wallets.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          New Requisition
        </Button>
      </div>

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

      {reqQuery.isError ? (
        <OfficeQueryErrorAlert error={reqQuery.error} onRetry={() => reqQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office requisitions"
          columns={columns}
          rows={reqQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={reqQuery.isPending}
          emptyTitle="No requisitions"
          emptyDescription="Submit a requisition to request funds."
        />
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Requisition"
        footer={
          <div className={styles.modalFooter}>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-requisition-form"
              variant="primary"
              loading={createMutation.isPending}
            >
              Submit
            </Button>
          </div>
        }
      >
        <form id="create-requisition-form" className={styles.formGrid} onSubmit={handleCreate}>
          {createErr.formError ? (
            <Alert variant="danger" title="Submission failed" description={createErr.formError} />
          ) : null}
          <Input
            label="Purpose"
            required
            value={purpose}
            error={createErr.fieldErrors.purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="Port clearance fees"
          />
          <Input
            label={`Amount (${officeCurrency})`}
            required
            value={amountInput}
            error={amountError ?? createErr.fieldErrors.amountMinor}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="250.00"
          />
          <Select
            label="Linked File (Optional)"
            value={fileId}
            options={[
              { value: "", label: "None" },
              ...(filesQuery.data?.items ?? []).map((f) => ({
                value: f.id,
                label: `${f.fileCode} — ${f.title}`,
              })),
            ]}
            onChange={(e) => setFileId(e.target.value)}
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.requisitionNo ?? ""}`}
        footer={
          <div className={styles.modalFooter}>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={transitionMutation.isPending}
              disabled={!rejectionReason.trim()}
              onClick={() =>
                rejectTarget && handleTransition(rejectTarget, "reject", rejectionReason.trim())
              }
            >
              Confirm Reject
            </Button>
          </div>
        }
      >
        <Textarea
          label="Rejection Reason"
          required
          value={rejectionReason}
          onChange={(e) => setRejectionReason(e.target.value)}
          placeholder="Explain why this requisition is rejected"
        />
      </Modal>
    </div>
  );
}
