"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  useApproveOfficeRequisition,
  useCommerceOfficeSettings,
  useCreateOfficeRequisition,
  useDisburseOfficeRequisition,
  useOfficeMembers,
  useOfficeRequisitions,
  useQrewOfficeFiles,
  useRejectOfficeRequisition,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, RequisitionDto, RequisitionStatus } from "@/contracts";
import { formatMoneyOrNeutral, parseMajorInput } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";
import {
  MoneyActionConfirmDialog,
  OfficeQueryErrorAlert,
  ServerPaginationBar,
  extractApiErrors,
  resolveSelectedFileOption,
  type MoneyConfirmState,
  type SelectedFileOption,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { buildRequisitionColumns } from "./office-requisition-columns";
import {
  ApproveRequisitionModal,
  CreateRequisitionModal,
  RejectRequisitionModal,
} from "./OfficeRequisitionModals";

const PAGE_SIZE = 25;

export function OfficeRequisitionsView({
  tenantId,
  officeId,
}: {
  tenantId: string;
  officeId: string;
}) {
  const terms = useTerms();
  const scope = useMemo(() => ({ type: "office" as const, tenantId, officeId }), [tenantId, officeId]);

  const canRead = useCan("office.requisition.read", scope).allowed;
  const canCreate = useCan("office.requisition.create", scope).allowed;
  const canApprove = useCan("office.requisition.approve", scope).allowed;
  const canReject = useCan("office.requisition.reject", scope).allowed;
  const canDisburse = useCan("office.requisition.disburse", scope).allowed;
  const canReadFiles = useCan("office.ops.file.read", scope).allowed;

  const [statusFilter, setStatusFilter] = useState<"all" | RequisitionStatus>("all");
  const [page, setPage] = useState(1);
  const [fileSearch, setFileSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<RequisitionDto | null>(null);
  const [rejectTarget, setRejectTarget] = useState<RequisitionDto | null>(null);
  const [disburseTarget, setDisburseTarget] = useState<RequisitionDto | null>(null);

  const [purpose, setPurpose] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<SelectedFileOption | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const createIdempotency = useIdempotencyKey(createOpen, {
    purpose,
    amountInput,
    fileId: selectedFile?.id ?? "",
  });
  const createSubmittingRef = useRef(false);

  const [approvedAmountInput, setApprovedAmountInput] = useState("");
  const [approveNote, setApproveNote] = useState("");
  const [approveAmountError, setApproveAmountError] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const reqQuery = useOfficeRequisitions(
    tenantId,
    officeId,
    {
      page,
      pageSize: PAGE_SIZE,
      ...(statusFilter === "all" ? {} : { status: statusFilter }),
    },
    { enabled: canRead }
  );
  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const membersQuery = useOfficeMembers(tenantId, officeId);
  const filesQuery = useQrewOfficeFiles(
    tenantId,
    officeId,
    {
      pageSize: 100,
      ...(fileSearch.trim() ? { search: fileSearch.trim() } : {}),
    },
    { enabled: canReadFiles }
  );

  const createMutation = useCreateOfficeRequisition(tenantId, officeId);
  const approveMutation = useApproveOfficeRequisition(tenantId, officeId);
  const rejectMutation = useRejectOfficeRequisition(tenantId, officeId);
  const disburseMutation = useDisburseOfficeRequisition(tenantId, officeId);

  const officeCurrency = settingsQuery.data?.currency as CurrencyCode | undefined;
  const currencyReady = Boolean(officeCurrency) && !settingsQuery.isError;

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of membersQuery.data ?? []) {
      map.set(m.membershipId.toLowerCase(), m.userName);
      if (m.userId) map.set(m.userId.toLowerCase(), m.userName);
    }
    return map;
  }, [membersQuery.data]);

  const fileLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of filesQuery.data?.items ?? []) {
      map.set(f.id.toLowerCase(), `${f.displayNumber} — ${f.title}`);
    }
    return map;
  }, [filesQuery.data]);

  const handleFileIdChange = (nextId: string) =>
    setSelectedFile((prev) => resolveSelectedFileOption(nextId, filesQuery.data?.items ?? [], prev));

  const handleCloseCreate = () => {
    if (createMutation.isPending) return;
    setCreateOpen(false);
    setFileSearch("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending || createSubmittingRef.current) return;
    setAmountError(null);
    if (!currencyReady || !officeCurrency) return;
    const parsed = parseMajorInput(amountInput, officeCurrency, { noun: "amount" });
    if (!parsed.ok || parsed.minor <= 0) {
      setAmountError(!parsed.ok ? parsed.message : "Amount must be greater than 0");
      return;
    }
    createSubmittingRef.current = true;
    try {
      await createMutation.mutateAsync({
        idempotencyKey: createIdempotency.key,
        body: { purpose: purpose.trim(), amountMinor: parsed.minor, ...(selectedFile?.id ? { fileId: selectedFile.id } : {}) },
      });
      createIdempotency.reset();
      setPurpose(""); setAmountInput(""); setSelectedFile(null); setFileSearch(""); setCreateOpen(false);
    } catch { createIdempotency.markError(); } finally { createSubmittingRef.current = false; }
  };

  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveTarget) return;
    setApproveAmountError(null);
    setActionError(null);

    let approvedAmountMinor: number | undefined;
    if (approvedAmountInput.trim()) {
      if (!currencyReady || !officeCurrency) return;
      const parsed = parseMajorInput(approvedAmountInput, officeCurrency, { noun: "amount" });
      if (!parsed.ok || parsed.minor <= 0) {
        setApproveAmountError(!parsed.ok ? parsed.message : "Amount must be greater than 0");
        return;
      }
      approvedAmountMinor = parsed.minor;
    }

    try {
      await approveMutation.mutateAsync({
        requisitionId: approveTarget.id,
        body: {
          ...(approvedAmountMinor !== undefined ? { approvedAmountMinor } : {}),
          ...(approveNote.trim() ? { note: approveNote.trim() } : {}),
        },
      });
      setApproveTarget(null);
      setApprovedAmountInput("");
      setApproveNote("");
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Approval failed.");
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectTarget) return;
    setActionError(null);
    try {
      await rejectMutation.mutateAsync({
        requisitionId: rejectTarget.id,
        body: { reason: rejectionReason.trim() },
      });
      setRejectTarget(null);
      setRejectionReason("");
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Rejection failed.");
    }
  };

  const handleDisburseConfirm = async () => {
    if (!disburseTarget) return;
    setActionError(null);
    try {
      await disburseMutation.mutateAsync(disburseTarget.id);
      setDisburseTarget(null);
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Disbursement failed.");
    }
  };

  const anyMutating =
    approveMutation.isPending || rejectMutation.isPending || disburseMutation.isPending;

  const columns: DataTableColumn<RequisitionDto>[] = buildRequisitionColumns({
    officeCurrency,
    memberNameById,
    fileLabelById,
    canApprove,
    canDisburse,
    canReject,
    anyMutating,
    onApprove: (row) => {
      setApproveTarget(row);
      setApprovedAmountInput("");
      setApproveNote("");
      setApproveAmountError(null);
    },
    onDisburse: (row) => setDisburseTarget(row),
    onReject: (row) => {
      setRejectTarget(row);
      setRejectionReason("");
    },
  });

  const disburseAmount = disburseTarget
    ? (disburseTarget.approvedAmountMinor ?? disburseTarget.requestedAmountMinor)
    : 0;
  const disburseConfirmState: MoneyConfirmState | null = disburseTarget
    ? {
        title: `Disburse ${disburseTarget.number}`,
        description: `Disburse ${formatMoneyOrNeutral(disburseAmount, officeCurrency)} into the requester's wallet? This creates a credit ledger entry.`,
        confirmLabel: "Confirm Disburse",
        variant: "default",
      }
    : null;

  if (!canRead) {
    return (
      <div className={styles.page}>
        <Alert
          variant="danger"
          title="Access restricted"
          description={`You do not have permission to view ${terms.office} requisitions.`}
        />
      </div>
    );
  }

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
        {canCreate ? (
          <Button variant="primary" disabled={!currencyReady} onClick={() => setCreateOpen(true)}>
            New Requisition
          </Button>
        ) : null}
      </div>

      {settingsQuery.isError ? (
        <Alert
          variant="info"
          title="Currency settings unavailable"
          description={`Configure commerce settings for this ${terms.office} before creating or approving monetary amounts.`}
        />
      ) : null}

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={statusFilter}
          onChange={(v) => {
            setStatusFilter(v as "all" | RequisitionStatus);
            setPage(1);
          }}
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
        <>
          <DataTable
            ariaLabel={`${terms.Office} requisitions`}
            enableToolbar
            searchPlaceholder="Search this page..."
            columns={columns}
            rows={reqQuery.data?.items ?? []}
            rowKey={(row) => row.id}
            isLoading={reqQuery.isPending}
            emptyTitle="No requisitions"
            emptyDescription="Submit a requisition to request funds."
          />
          <ServerPaginationBar
            meta={reqQuery.data?.meta}
            page={page}
            onPageChange={setPage}
            itemLabel="requisitions"
          />
        </>
      )}

      {canCreate ? (
        <CreateRequisitionModal
          open={createOpen}
          onClose={handleCloseCreate}
          onSubmit={handleCreate}
          purpose={purpose}
          onPurposeChange={setPurpose}
          amountInput={amountInput}
          onAmountInputChange={setAmountInput}
          selectedFile={selectedFile}
          onFileIdChange={handleFileIdChange}
          files={filesQuery.data?.items ?? []}
          canReadFiles={canReadFiles}
          fileSearch={fileSearch}
          onFileSearchChange={setFileSearch}
          officeCurrency={officeCurrency}
          currencyReady={currencyReady}
          amountError={amountError}
          createError={createMutation.error}
          isPending={createMutation.isPending}
        />
      ) : null}

      <ApproveRequisitionModal
        target={approveTarget}
        officeCurrency={officeCurrency}
        currencyReady={currencyReady}
        approvedAmountInput={approvedAmountInput}
        onApprovedAmountChange={setApprovedAmountInput}
        note={approveNote}
        onNoteChange={setApproveNote}
        amountError={approveAmountError}
        approveError={approveMutation.error}
        onClose={() => setApproveTarget(null)}
        onSubmit={handleApproveSubmit}
        isPending={approveMutation.isPending}
      />

      <RejectRequisitionModal
        target={rejectTarget}
        rejectionReason={rejectionReason}
        onReasonChange={setRejectionReason}
        rejectError={rejectMutation.error}
        onClose={() => setRejectTarget(null)}
        onConfirm={() => void handleRejectConfirm()}
        isPending={rejectMutation.isPending}
      />

      <MoneyActionConfirmDialog
        state={disburseConfirmState}
        loading={disburseMutation.isPending}
        onClose={() => setDisburseTarget(null)}
        onConfirm={() => void handleDisburseConfirm()}
      />
    </div>
  );
}
