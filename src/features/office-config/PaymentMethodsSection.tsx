"use client";

import React, { useState } from "react";
import {
  isApiError,
  useArchivePaymentMethod,
  useCreatePaymentMethod,
  usePaymentMethods,
  useRenamePaymentMethod,
  useReorderPaymentMethods,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { PaymentMethodDto } from "@/contracts";
import styles from "./PaymentMethodsSection.module.css";

interface PaymentMethodsSectionProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly canManage: boolean;
}

export function buildReorderedMethodIds(
  items: readonly PaymentMethodDto[],
  index: number,
  direction: -1 | 1
): string[] | null {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return null;
  }
  const next = items.map((m) => m.id);
  const currentId = next[index]!;
  next[index] = next[target]!;
  next[target] = currentId;
  return next;
}

function getApiMessage(err: unknown, fallback: string): string {
  return isApiError(err) ? err.message || fallback : err instanceof Error ? err.message : fallback;
}

export function PaymentMethodsSection({
  tenantId,
  officeId,
  canManage,
}: PaymentMethodsSectionProps) {
  const { showToast } = useUiFeedback();
  const methodsQuery = usePaymentMethods(tenantId, officeId);
  const createMutation = useCreatePaymentMethod(tenantId, officeId);
  const renameMutation = useRenamePaymentMethod(tenantId, officeId);
  const reorderMutation = useReorderPaymentMethods(tenantId, officeId);
  const archiveMutation = useArchivePaymentMethod(tenantId, officeId);

  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [renameTarget, setRenameTarget] = useState<PaymentMethodDto | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const [archiveTarget, setArchiveTarget] = useState<PaymentMethodDto | null>(null);

  const items = methodsQuery.data?.items ?? [];
  const busy =
    createMutation.isPending ||
    renameMutation.isPending ||
    reorderMutation.isPending ||
    archiveMutation.isPending;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setActionError(null);

    const trimmed = newName.trim();
    if (!trimmed) {
      setAddError("Enter a payment method name");
      return;
    }
    if (trimmed.length > 60) {
      setAddError("Name must be 60 characters or fewer");
      return;
    }

    try {
      const created = await createMutation.mutateAsync({ name: trimmed });
      setNewName("");
      showToast(`Added payment method "${created.name}"`, "success");
    } catch (err) {
      setAddError(getApiMessage(err, "Failed to add payment method."));
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    setActionError(null);
    const ids = buildReorderedMethodIds(items, index, direction);
    if (!ids) return;
    try {
      await reorderMutation.mutateAsync({ ids });
      showToast("Updated payment method order", "success");
    } catch (err) {
      setActionError(getApiMessage(err, "Failed to reorder payment methods."));
    }
  }

  async function handleRenameSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!renameTarget) return;
    setRenameError(null);

    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError("Enter a payment method name");
      return;
    }
    if (trimmed.length > 60) {
      setRenameError("Name must be 60 characters or fewer");
      return;
    }

    try {
      await renameMutation.mutateAsync({
        methodId: renameTarget.id,
        body: { name: trimmed },
      });
      showToast(`Renamed payment method to "${trimmed}"`, "success");
      setRenameTarget(null);
      setRenameValue("");
    } catch (err) {
      setRenameError(getApiMessage(err, "Failed to rename payment method."));
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setActionError(null);
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      showToast(`Archived "${archiveTarget.name}"`, "success");
      setArchiveTarget(null);
    } catch (err) {
      setActionError(getApiMessage(err, "Failed to archive payment method."));
    }
  }

  return (
    <Section
      title="Payment methods"
      description="Configure the payment methods available when recording client payments. Archived methods stay on past receipts but cannot be selected for new payments."
    >
      <div className={styles.sectionWrap}>
        {!canManage ? (
          <Alert
            variant="info"
            title="Read-only access"
            description="You can view configured payment methods, but you need payment methods management permission to edit them."
          />
        ) : null}

        {actionError ? <Alert variant="danger" title="Action failed" description={actionError} /> : null}

        {canManage ? (
          <form className={styles.addForm} onSubmit={(e) => void handleAdd(e)}>
            <div className={styles.addInput}>
              <Input
                label="Add payment method"
                value={newName}
                placeholder="e.g. Corporate card"
                maxLength={60}
                disabled={busy}
                error={addError ?? undefined}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={createMutation.isPending}
              disabled={busy}
            >
              Add method
            </Button>
          </form>
        ) : null}

        {methodsQuery.isLoading ? (
          <Stack gap="2" role="status" aria-busy="true">
            <Skeleton height="52px" />
            <Skeleton height="52px" />
            <Skeleton height="52px" />
          </Stack>
        ) : methodsQuery.error ? (
          <Alert
            variant="danger"
            title="Could not load payment methods"
            description={getApiMessage(methodsQuery.error, "Failed to load payment methods.")}
            action={
              <Button size="sm" variant="secondary" onClick={() => void methodsQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon="invoice"
            title="No payment methods"
            description="Add a payment method above to start recording client payments."
          />
        ) : (
          <div className={styles.list}>
            {items.map((method, index) => {
              const isArchived = method.status === "archived";
              return (
                <div key={method.id} className={styles.row}>
                  <div className={styles.rowInfo}>
                    <span className={styles.rowOrder}>{index + 1}.</span>
                    <span className={styles.rowName}>{method.name}</span>
                    <Badge variant={isArchived ? "neutral" : "success"}>
                      {isArchived ? "Archived" : "Active"}
                    </Badge>
                  </div>

                  {canManage ? (
                    <div className={styles.rowActions}>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || index === 0}
                        aria-label={`Move ${method.name} up`}
                        onClick={() => void handleMove(index, -1)}
                      >
                        Move up
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || index === items.length - 1}
                        aria-label={`Move ${method.name} down`}
                        onClick={() => void handleMove(index, 1)}
                      >
                        Move down
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy || isArchived}
                        onClick={() => {
                          setRenameTarget(method);
                          setRenameValue(method.name);
                          setRenameError(null);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy || isArchived}
                        onClick={() => setArchiveTarget(method)}
                      >
                        Archive
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => {
          if (renameMutation.isPending) return;
          setRenameTarget(null);
          setRenameError(null);
        }}
        title="Rename payment method"
        size="sm"
        closeDisabled={renameMutation.isPending}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={renameMutation.isPending}
              onClick={() => {
                setRenameTarget(null);
                setRenameError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="rename-payment-method-form"
              variant="primary"
              size="sm"
              loading={renameMutation.isPending}
              disabled={renameMutation.isPending}
            >
              Save name
            </Button>
          </>
        }
      >
        <form id="rename-payment-method-form" onSubmit={(e) => void handleRenameSubmit(e)}>
          <Input
            label="Method name"
            value={renameValue}
            maxLength={60}
            disabled={renameMutation.isPending}
            error={renameError ?? undefined}
            onChange={(e) => setRenameValue(e.target.value)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => {
          if (!archiveMutation.isPending) setArchiveTarget(null);
        }}
        onConfirm={() => void handleConfirmArchive()}
        title="Archive payment method"
        description={
          archiveTarget
            ? `Archive "${archiveTarget.name}"? Existing receipts keep this name, and it can no longer be used for new payments.`
            : ""
        }
        confirmLabel="Archive"
        variant="danger"
        loading={archiveMutation.isPending}
      />
    </Section>
  );
}
