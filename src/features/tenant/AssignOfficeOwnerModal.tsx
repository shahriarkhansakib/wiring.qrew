"use client";

import React, { useState } from "react";
import { isApiError, useAssignOfficeOwner, useTenantMembers } from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, EmptyState, Select, Skeleton, Stack } from "@/components/ui";
import type { OfficeWithOwnerDto } from "@/contracts";
import { useTerms } from "@/lib/terms";

export function AssignOfficeOwnerModalContent({
  tenantId,
  office,
  onClose,
}: {
  tenantId: string;
  office: OfficeWithOwnerDto;
  onClose: () => void;
}) {
  const t = useTerms();
  const { snapshot } = useAccess();
  const { showToast } = useUiFeedback();
  const membersQuery = useTenantMembers(tenantId);
  const assignOwner = useAssignOfficeOwner(tenantId, office.id);
  const [selectedId, setSelectedId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selfUserId = snapshot?.subject.userId;
  const candidates = (membersQuery.data ?? []).filter(
    (m) => m.status === "active" && m.id !== office.owner?.membershipId
  );
  const target = candidates.find((m) => m.id === selectedId) ?? candidates[0];

  const submit = async () => {
    if (!target) return;
    // Moving ownership takes access from someone, so it is confirmed first.
    if (office.owner && !confirming) {
      setConfirming(true);
      return;
    }
    setError(null);
    try {
      await assignOwner.mutateAsync({ membershipId: target.id });
      showToast(
        target.userId === selfUserId
          ? `You now own ${office.name}. You can open it from the list.`
          : `${target.name} now owns ${office.name}.`,
        "success"
      );
      onClose();
    } catch (err) {
      setConfirming(false);
      setError(isApiError(err) ? err.message : `Could not set the ${t.office} owner.`);
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="3">
          {error ? <Alert variant="danger" title="Owner not changed" description={error} /> : null}
          {membersQuery.isLoading ? (
            <Skeleton height="44px" />
          ) : membersQuery.isError ? (
            <Alert
              variant="danger"
              title={`Unable to load ${t.members}`}
              description={
                isApiError(membersQuery.error)
                  ? membersQuery.error.message
                  : `Could not load ${t.members}.`
              }
              action={
                <Button size="sm" variant="secondary" onClick={() => void membersQuery.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : !target ? (
            <EmptyState
              size="sm"
              title={`No one else to choose`}
              description={`Invite a ${t.member} to the ${t.tenant} first.`}
            />
          ) : confirming && office.owner ? (
            <Alert
              variant="warning"
              title={`Change the owner of ${office.name}?`}
              description={`${office.owner.name} loses owner access and stays in the ${t.office} without a role. ${target.name} gains owner access.`}
            />
          ) : (
            <Select
              label={`${t.Office} Owner`}
              value={target.id}
              onChange={(e) => setSelectedId(e.target.value)}
              options={candidates.map((m) => ({
                value: m.id,
                label: `${m.name}${m.userId === selfUserId ? " (you)" : ""} · ${m.email}`,
              }))}
            />
          )}
        </Stack>
      </div>
      <div className="modal-footer">
        <Button
          variant="secondary"
          disabled={assignOwner.isPending}
          onClick={confirming ? () => setConfirming(false) : onClose}
        >
          {confirming ? "Back" : "Cancel"}
        </Button>
        <Button
          variant="primary"
          disabled={!target || membersQuery.isError}
          loading={assignOwner.isPending}
          onClick={() => void submit()}
        >
          {office.owner ? "Change owner" : "Assign owner"}
        </Button>
      </div>
    </>
  );
}
