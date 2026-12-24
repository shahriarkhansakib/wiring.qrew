"use client";

import React, { useState } from "react";
import {
  useAttachExpenseReceipt,
  useDeleteExpenseReceipt,
  useExpenseReceiptLink,
  useExpenseReceipts,
} from "@/api";
import { Alert, Button, ConfirmDialog, Input, Modal } from "@/components/ui";
import { MAX_EXPENSE_RECEIPTS, type ExpenseDto, type ReceiptDto } from "@/contracts";
import { formatDhakaDate } from "@/lib/summary-format";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import {
  checkReceiptFile,
  formatReceiptSize,
  isReceiptsNotConfigured,
  isSafeReceiptUrl,
  RECEIPT_ACCEPT,
  RECEIPT_LIMIT_MESSAGE,
  RECEIPT_RULES,
  receiptErrorMessage,
  receiptTypeLabel,
} from "./receipt-helpers";

interface ExpenseReceiptsModalProps {
  tenantId: string;
  officeId: string;
  expense: ExpenseDto;
  /** Opened right after recording, to offer attaching the bill. */
  justRecorded: boolean;
  canRead: boolean;
  canUpload: boolean;
  canDelete: boolean;
  onClose: () => void;
}

export function ExpenseReceiptsModal({
  tenantId,
  officeId,
  expense,
  justRecorded,
  canRead,
  canUpload,
  canDelete,
  onClose,
}: ExpenseReceiptsModalProps) {
  const listQuery = useExpenseReceipts(tenantId, officeId, expense.id, { enabled: canRead });
  const attach = useAttachExpenseReceipt(tenantId, officeId);
  const link = useExpenseReceiptLink(tenantId, officeId);
  const remove = useDeleteExpenseReceipt(tenantId, officeId);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [openError, setOpenError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ receipt: ReceiptDto; label: string } | null>(
    null
  );

  const voided = expense.status === "voided";
  const receipts = listQuery.data?.items ?? [];
  const atLimit = receipts.length >= MAX_EXPENSE_RECEIPTS;
  const notConfigured = [listQuery.error, attach.error].some(isReceiptsNotConfigured);

  const handleChoose = (chosen: File | null) => {
    attach.reset();
    setFile(chosen);
    setFileError(chosen ? checkReceiptFile(chosen) : null);
  };

  const handleAttach = async () => {
    if (!file || checkReceiptFile(file)) return;
    try {
      await attach.mutateAsync({ expenseId: expense.id, file });
      setFile(null);
      setInputKey((k) => k + 1);
    } catch {
      // surfaced via attach.error
    }
  };

  const handleOpen = async (receiptId: string) => {
    setOpenError(null);
    // Opened before the request, or the browser blocks it as a pop-up.
    const tab = window.open("", "_blank");
    if (!tab) {
      setOpenError("Your browser blocked the new tab. Allow pop-ups for this site and try again.");
      return;
    }
    tab.opener = null;
    try {
      const { url } = await link.mutateAsync({ expenseId: expense.id, receiptId });
      if (!isSafeReceiptUrl(url)) throw new Error("Unsafe receipt link");
      tab.location.replace(url);
    } catch (error) {
      tab.close();
      setOpenError(receiptErrorMessage(error));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove.mutateAsync({ expenseId: expense.id, receiptId: deleteTarget.receipt.id });
    } catch {
      // surfaced via remove.error
    }
    setDeleteTarget(null);
  };

  return (
    <>
      <Modal
        open
        onClose={onClose}
        // A failure must be seen: the dialog stays until the upload has finished.
        closeDisabled={attach.isPending}
        title={`Receipts · ${expense.number}`}
        description={expense.description}
        footer={
          <div className={styles.modalFooter}>
            <Button variant="secondary" disabled={attach.isPending} onClick={onClose}>
              {justRecorded && attach.data === undefined ? "Skip for now" : "Close"}
            </Button>
          </div>
        }
      >
        <div className={styles.formGrid}>
          {justRecorded ? (
            <Alert
              variant="success"
              title={`Expense ${expense.number} recorded`}
              description="Attach its receipt now, or do it later from the expense list."
            />
          ) : null}
          {voided ? (
            <p className={styles.muted}>
              This expense is voided. Its receipts stay as they are.
            </p>
          ) : null}

          {notConfigured ? (
            <Alert
              variant="info"
              title="Receipts are not set up yet"
              description="Private file storage has not been configured. The expense itself is saved."
            />
          ) : (
            <>
              {canRead ? (
                listQuery.isError ? (
                  <OfficeQueryErrorAlert
                    error={listQuery.error}
                    title="Failed to load receipts"
                    onRetry={() => listQuery.refetch()}
                  />
                ) : listQuery.isPending ? (
                  <p className={styles.muted} role="status">
                    Loading receipts…
                  </p>
                ) : receipts.length === 0 ? (
                  <p className={styles.muted}>No receipts attached.</p>
                ) : (
                  receipts.map((receipt, index) => {
                    const label = `Receipt ${index + 1}`;
                    return (
                      <div key={receipt.id} className={styles.toolbar}>
                        <div>
                          <div>{`${label} · ${receiptTypeLabel(receipt.contentType)}`}</div>
                          <div className={styles.muted}>
                            {`${formatReceiptSize(receipt.bytes)} · ${formatDhakaDate(receipt.createdAt)}`}
                          </div>
                        </div>
                        <div className={styles.actionsRow}>
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-label={`Open ${label}`}
                            disabled={link.isPending}
                            onClick={() => void handleOpen(receipt.id)}
                          >
                            Open
                          </Button>
                          {canDelete && !voided ? (
                            <Button
                              size="sm"
                              variant="danger-soft"
                              aria-label={`Delete ${label}`}
                              disabled={remove.isPending}
                              onClick={() => {
                                remove.reset();
                                setDeleteTarget({ receipt, label });
                              }}
                            >
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })
                )
              ) : null}

              {openError ? (
                <Alert variant="danger" title="Could not open" description={openError} />
              ) : null}
              {remove.error ? (
                <Alert
                  variant="danger"
                  title="Delete failed"
                  description={receiptErrorMessage(remove.error)}
                />
              ) : null}

              {canUpload && !voided ? (
                <div className={styles.stageBox}>
                  <Input
                    key={inputKey}
                    type="file"
                    label="Receipt file"
                    accept={RECEIPT_ACCEPT}
                    hint={atLimit ? RECEIPT_LIMIT_MESSAGE : RECEIPT_RULES}
                    error={fileError ?? undefined}
                    disabled={atLimit || attach.isPending}
                    onChange={(e) => handleChoose(e.target.files?.[0] ?? null)}
                  />
                  {attach.error ? (
                    <Alert
                      variant="danger"
                      title="Not attached"
                      description={receiptErrorMessage(attach.error)}
                    />
                  ) : null}
                  {attach.isSuccess && !file ? (
                    <p className={styles.muted} role="status">
                      Receipt attached.
                    </p>
                  ) : null}
                  <div className={styles.actionsRow}>
                    <Button
                      variant="primary"
                      disabled={atLimit || !file || Boolean(fileError)}
                      loading={attach.isPending}
                      onClick={() => void handleAttach()}
                    >
                      Attach
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete receipt?"
        description={`${deleteTarget?.label ?? "This receipt"} of ${expense.number} and its file are removed for good.`}
        confirmLabel="Delete"
        variant="danger"
        loading={remove.isPending}
      />
    </>
  );
}
