"use client";

import React from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button } from "@/components/ui";
import type { OfficeWithOwnerDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { AssignOfficeOwnerModalContent } from "./AssignOfficeOwnerModal";
import styles from "./TenantOfficesView.module.css";

export function OfficeListHeader() {
  const t = useTerms();
  return (
    <div className={styles.listHeader}>
      <div>{t.Office}</div>
      <div>Owner</div>
      <div>Slug</div>
      <div>Created</div>
      <div>Status</div>
      <div className={styles.headerActions}>Actions</div>
    </div>
  );
}

export function OfficeOwnerCell({
  tenantId,
  office,
  canAssign,
}: {
  tenantId: string;
  office: OfficeWithOwnerDto;
  canAssign: boolean;
}) {
  const { openModal, closeModal } = useUiFeedback();
  const action = office.owner ? "Change" : "Assign";

  const handleOpen = () => {
    openModal({
      title: `${action} owner: ${office.name}`,
      content: (
        <AssignOfficeOwnerModalContent tenantId={tenantId} office={office} onClose={closeModal} />
      ),
    });
  };

  return (
    <div className={styles.colOwner}>
      {office.owner ? (
        <span className={styles.metaText} title={office.owner.email}>
          {office.owner.name}
        </span>
      ) : (
        <span className={styles.noOwner}>No owner yet</span>
      )}
      {canAssign ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label={`${action} owner of ${office.name}`}
          onClick={handleOpen}
        >
          {action} owner
        </Button>
      ) : null}
    </div>
  );
}
