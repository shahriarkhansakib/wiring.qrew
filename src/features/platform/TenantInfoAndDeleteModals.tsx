"use client";

import React, { useState } from "react";
import { isApiError, useDeleteTenant } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  DescriptionList,
  Input,
  Modal,
  Stack,
} from "@/components/ui";
import type { PlatformTenantListItemDto } from "@/contracts";
import styles from "./PlatformModals.module.css";
import { useTerms } from "@/lib/terms";

export function OwnerProfileModal({
  tenant,
  onClose,
}: {
  tenant: PlatformTenantListItemDto;
  onClose: () => void;
}) {
  const terms = useTerms();
  return (
    <Modal
      open
      onClose={onClose}
      title={`Organization Information: ${tenant.name}`}
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <Stack gap="4">
        <DescriptionList
          items={[
            { label: "Organization", value: tenant.name },
            { label: "Slug", value: <Badge variant="mono">{tenant.slug}</Badge> },
            { label: "Owner Name", value: tenant.ownerName || "—" },
            { label: "Owner Email", value: tenant.ownerEmail || "—" },
            { label: "Plan", value: tenant.planKey || "—" },
            { label: "Lifecycle Status", value: tenant.lifecycleStatus ?? tenant.status },
            { label: terms.Offices, value: String(tenant.officeCount) },
            { label: terms.Members, value: String(tenant.memberCount) },
          ]}
        />
      </Stack>
    </Modal>
  );
}

export function DeleteTenantModal({
  tenant,
  onClose,
}: {
  tenant: PlatformTenantListItemDto;
  onClose: () => void;
}) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const deleteMutation = useDeleteTenant();
  const [typedConfirm, setTypedConfirm] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const confirmTarget = (tenant.ownerEmail || tenant.slug || tenant.name).trim();
  const isMatched = typedConfirm.trim().toLowerCase() === confirmTarget.toLowerCase();

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMatched) return;
    setFormError(null);
    try {
      await deleteMutation.mutateAsync(tenant.id);
      showToast(`Organization "${tenant.name}" permanently deleted.`, "success");
      onClose();
    } catch (err) {
      const msg = isApiError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : "Delete failed.";
      setFormError(msg);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Permanently Delete Organization"
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={onClose} disabled={deleteMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="platform-delete-tenant-form"
            variant="danger"
            disabled={!isMatched}
            loading={deleteMutation.isPending}
          >
            Permanently Delete
          </Button>
        </div>
      }
    >
      <form id="platform-delete-tenant-form" onSubmit={handleDelete}>
        <Stack gap="4">
          <Alert
            variant="danger"
            title="Warning: This action cannot be undone"
            description={`This will permanently delete ${tenant.name} (${tenant.officeCount} ${terms.offices}, ${tenant.memberCount} ${terms.members}). ${terms.Tenants} must have 0 ${terms.offices} before deletion.`}
          />
          {formError ? <Alert variant="danger" title="Delete blocked" description={formError} /> : null}
          <div>
            <div>To confirm deletion, enter the confirmation value below:</div>
            <span className={styles.monoCode}>{confirmTarget}</span>
          </div>
          <Input
            label="Confirmation"
            required
            placeholder={confirmTarget}
            value={typedConfirm}
            onChange={(e) => setTypedConfirm(e.target.value)}
          />
        </Stack>
      </form>
    </Modal>
  );
}
