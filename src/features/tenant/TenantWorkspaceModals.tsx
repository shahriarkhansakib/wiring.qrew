"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCreateTenantOffice,
  useSubscriptionPlans,
  useTenants,
  useUpdateTenant,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Select, Stack } from "@/components/ui";
import type { TenantLifecycleStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";

const LIFECYCLE_OPTIONS: Array<{ value: TenantLifecycleStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "expired", label: "Expired" },
  { value: "pending", label: "Pending" },
  { value: "suspended", label: "Suspended" },
  { value: "cancelled", label: "Cancelled" },
];

export function EditTenantModalContent({
  tenantId,
  onCancel,
}: {
  tenantId: string;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const tenantsQuery = useTenants();
  const plansQuery = useSubscriptionPlans();
  const updateMutation = useUpdateTenant();

  const tenant = useMemo(
    () => (tenantsQuery.data ?? []).find((t) => t.id === tenantId),
    [tenantsQuery.data, tenantId]
  );
  const plans = useMemo(() => plansQuery.data?.items ?? [], [plansQuery.data]);

  const [planKey, setPlanKey] = useState(tenant?.planKey || "Enterprise");
  const [lifecycleStatus, setLifecycleStatus] = useState<TenantLifecycleStatus>(
    tenant?.lifecycleStatus ?? "active"
  );
  const [formError, setFormError] = useState<string | null>(null);

  const planOptions = useMemo(() => {
    if (plans.length === 0) return [{ value: planKey, label: planKey }];
    return plans.map((p) => ({
      value: p.key,
      label: `${p.name}${p.isCustom ? " (Custom)" : ""} — ${formatMoney(p.monthlyPriceMinor, p.currency)}/mo`,
    }));
  }, [plans, planKey]);

  if (!tenant) return null;

  const handleSave = async () => {
    setFormError(null);
    try {
      await updateMutation.mutateAsync({
        tenantId,
        body: { planKey, lifecycleStatus },
      });
      closeModal();
      showToast(`Tenant "${tenant.name}" updated successfully.`, "success");
    } catch (err) {
      setFormError(isApiError(err) ? err.message : "Failed to update tenant.");
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <Stack gap="4">
          {formError ? <Alert variant="danger" title="Update failed" description={formError} /> : null}
          <Input label="Tenant Name" value={tenant.name} readOnly disabled />
          <Select
            label="Subscription Plan"
            value={planKey}
            onChange={(e) => setPlanKey(e.target.value)}
            options={planOptions}
          />
          <Select
            label="Tenant Status"
            value={lifecycleStatus}
            onChange={(e) => setLifecycleStatus(e.target.value as TenantLifecycleStatus)}
            options={LIFECYCLE_OPTIONS}
          />
        </Stack>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={updateMutation.isPending}>
          Cancel
        </Button>
        <Button variant="primary" onClick={handleSave} loading={updateMutation.isPending}>
          Save Changes
        </Button>
      </div>
    </>
  );
}

export function CreateOfficeModalContent({
  tenantId,
  onCancel,
}: {
  tenantId: string;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const createOfficeMutation = useCreateTenantOffice();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError("Office name is required.");
      return;
    }
    setFormError(null);
    try {
      const created = await createOfficeMutation.mutateAsync({
        tenantId,
        body: { name: cleanName, location: location.trim() || undefined },
      });
      closeModal();
      showToast(`Office "${created.name}" created.`, "success");
    } catch (err) {
      setFormError(isApiError(err) ? err.message : "Failed to create office.");
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-create-office-form" onSubmit={handleCreate}>
          <Stack gap="4">
            {formError ? <Alert variant="danger" title="Could not create office" description={formError} /> : null}
            <Input
              label="Office / Branch Name"
              required
              placeholder="e.g. Downtown Regional Office"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFormError(null);
              }}
            />
            <Input
              label="Location / Address"
              placeholder="e.g. 450 Market Street, Suite 800"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={createOfficeMutation.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-create-office-form"
          variant="primary"
          loading={createOfficeMutation.isPending}
        >
          Create Office
        </Button>
      </div>
    </>
  );
}
