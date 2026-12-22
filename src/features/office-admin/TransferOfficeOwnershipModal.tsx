"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useTransferOfficeOwnership } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, EmptyState, Select, Stack } from "@/components/ui";
import type { OfficeAssignmentDto } from "@/contracts";
import { useTerms } from "@/lib/terms";

/** Shown to the Office Owner and to a Tenant Owner who is in the office. */
export function TransferOwnershipButton({
  tenantId,
  officeId,
  owner,
  assignments,
  disabled,
}: {
  readonly tenantId: string;
  readonly officeId: string;
  readonly owner: OfficeAssignmentDto;
  readonly assignments: readonly OfficeAssignmentDto[];
  readonly disabled: boolean;
}) {
  const { openModal, closeModal } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );
  const tenantScope = useMemo(() => ({ type: "tenant" as const, tenantId }), [tenantId]);
  const ownsOffice = useCan("office.owner.transfer", officeScope).allowed;
  const assignsOwners = useCan("tenant.office.assign_owner", tenantScope).allowed;
  if (!ownsOffice && !assignsOwners) return null;

  const handleOpen = () => {
    openModal({
      title: "Transfer ownership",
      content: (
        <TransferOfficeOwnershipModalContent
          tenantId={tenantId}
          officeId={officeId}
          owner={owner}
          candidates={assignments.filter((a) => a.id !== owner.id)}
          onClose={closeModal}
        />
      ),
    });
  };

  return (
    <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={handleOpen}>
      Transfer ownership
    </Button>
  );
}

function TransferOfficeOwnershipModalContent({
  tenantId,
  officeId,
  owner,
  candidates,
  onClose,
}: {
  readonly tenantId: string;
  readonly officeId: string;
  readonly owner: OfficeAssignmentDto;
  /** Active office members other than the owner. */
  readonly candidates: readonly OfficeAssignmentDto[];
  readonly onClose: () => void;
}) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const transfer = useTransferOfficeOwnership(tenantId, officeId);
  const [selectedId, setSelectedId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = candidates.find((c) => c.membershipId === selectedId) ?? candidates[0];

  const submit = async () => {
    if (!target) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setError(null);
    try {
      await transfer.mutateAsync({ targetMembershipId: target.membershipId });
      showToast(`${target.userName} now owns this ${t.office}.`, "success");
      onClose();
    } catch (err) {
      setConfirming(false);
      setError(isApiError(err) ? err.message : "Could not transfer ownership.");
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="3">
          {error ? (
            <Alert variant="danger" title="Ownership not transferred" description={error} />
          ) : null}
          {!target ? (
            <EmptyState
              size="sm"
              title="No one to transfer to"
              description={`Add another ${t.member} to this ${t.office} first.`}
            />
          ) : confirming ? (
            <Alert
              variant="warning"
              title={`Transfer ownership of ${owner.officeName}?`}
              description={`${owner.userName} loses owner access and stays in the ${t.office} without a role. ${target.userName} gains owner access.`}
            />
          ) : (
            <Select
              label="New owner"
              value={target.membershipId}
              onChange={(e) => setSelectedId(e.target.value)}
              options={candidates.map((c) => ({
                value: c.membershipId,
                label: `${c.userName} · ${c.userEmail}`,
              }))}
            />
          )}
        </Stack>
      </div>
      <div className="modal-footer">
        <Button
          variant="secondary"
          disabled={transfer.isPending}
          onClick={confirming ? () => setConfirming(false) : onClose}
        >
          {confirming ? "Back" : "Cancel"}
        </Button>
        <Button
          variant="primary"
          disabled={!target}
          loading={transfer.isPending}
          onClick={() => void submit()}
        >
          Transfer ownership
        </Button>
      </div>
    </>
  );
}
