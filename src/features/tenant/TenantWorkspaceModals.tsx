"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCreateTenantWorkspaceOffice,
  useSubscriptionPlans,
  useTenantOverview,
  useUpdateTenant,
  useUpdateTenantWorkspaceOffice,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Select, Skeleton, Stack } from "@/components/ui";
import type {
  OfficeLifecycleStatus,
  TenantLifecycleStatus,
  TenantOfficeDto,
  TenantOverviewDto,
} from "@/contracts";
import { formatMoney } from "@/lib/money";
import { extractFieldErrors } from "./tenant-workspace-utils";

const LIFECYCLE_OPTIONS: Array<{ value: TenantLifecycleStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "expired", label: "Expired" },
  { value: "pending", label: "Pending" },
  { value: "suspended", label: "Suspended" },
  { value: "cancelled", label: "Cancelled" },
];

function EditTenantForm({
  tenantId,
  tenant,
  onCancel,
}: {
  tenantId: string;
  tenant: TenantOverviewDto;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const plansQuery = useSubscriptionPlans();
  const updateMutation = useUpdateTenant();
  const plans = useMemo(() => plansQuery.data?.items ?? [], [plansQuery.data]);

  const [planKey, setPlanKey] = useState(tenant.planKey || "Enterprise");
  const [lifecycleStatus, setLifecycleStatus] = useState<TenantLifecycleStatus>(
    tenant.lifecycleStatus
  );
  const [formError, setFormError] = useState<string | null>(null);

  const planOptions = useMemo(() => {
    if (plans.length === 0) return [{ value: planKey, label: planKey }];
    return plans.map((p) => ({
      value: p.key,
      label: `${p.name}${p.isCustom ? " (Custom)" : ""} — ${formatMoney(p.monthlyPriceMinor, p.currency)}/mo`,
    }));
  }, [plans, planKey]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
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
        <form id="tenant-edit-form" onSubmit={(e) => void handleSave(e)}>
          <Stack gap="4">
            {formError ? (
              <Alert variant="danger" title="Update failed" description={formError} />
            ) : null}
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
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={updateMutation.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-edit-form"
          variant="primary"
          loading={updateMutation.isPending}
        >
          Save Changes
        </Button>
      </div>
    </>
  );
}

export function EditTenantModalContent({
  tenantId,
  onCancel,
}: {
  tenantId: string;
  onCancel: () => void;
}) {
  const overviewQuery = useTenantOverview(tenantId);

  if (overviewQuery.isLoading) {
    return (
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="3">
          <Skeleton height="44px" />
          <Skeleton height="44px" />
          <Skeleton height="44px" />
        </Stack>
      </div>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <>
        <div className="modal-body" id="modal-body">
          <Alert
            variant="danger"
            title="Unable to load tenant details"
            description={
              isApiError(overviewQuery.error)
                ? overviewQuery.error.message
                : "Tenant details could not be loaded."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => void overviewQuery.refetch()}>
                Retry
              </Button>
            }
          />
        </div>
        <div className="modal-footer">
          <Button variant="secondary" onClick={onCancel}>
            Close
          </Button>
        </div>
      </>
    );
  }

  const tenant = overviewQuery.data;
  return (
    <EditTenantForm
      key={`${tenant.id}-${tenant.planKey}-${tenant.lifecycleStatus}`}
      tenantId={tenantId}
      tenant={tenant}
      onCancel={onCancel}
    />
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
  const createOfficeMutation = useCreateTenantWorkspaceOffice(tenantId);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFieldErrors({ name: "Office name is required." });
      return;
    }
    setFieldErrors({});
    setFormError(null);
    try {
      const created = await createOfficeMutation.mutateAsync({
        name: cleanName,
        location: location.trim() || undefined,
      });
      closeModal();
      showToast(`Office "${created.name}" created.`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        closeModal();
        showToast(err.message, "danger");
        return;
      }
      const mapped = extractFieldErrors(err, ["name", "location"], "Failed to create office.");
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-create-office-form" onSubmit={(e) => void handleCreate(e)}>
          <Stack gap="4">
            {formError ? (
              <Alert variant="danger" title="Could not create office" description={formError} />
            ) : null}
            <Input
              label="Office / Branch Name"
              required
              placeholder="e.g. Downtown Regional Office"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: "" }));
                setFormError(null);
              }}
              error={fieldErrors.name}
            />
            <Input
              label="Location / Address"
              placeholder="e.g. 450 Market Street, Suite 800"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setFieldErrors((prev) => ({ ...prev, location: "" }));
              }}
              error={fieldErrors.location}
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

const BASE_OFFICE_STATUS_OPTIONS: Array<{ value: OfficeLifecycleStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];

export function EditOfficeModalContent({
  tenantId,
  office,
  onCancel,
}: {
  tenantId: string;
  office: TenantOfficeDto;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const updateOffice = useUpdateTenantWorkspaceOffice(tenantId);

  const [name, setName] = useState(office.name);
  const [location, setLocation] = useState(office.location);
  const [lifecycleStatus, setLifecycleStatus] = useState<OfficeLifecycleStatus>(
    office.lifecycleStatus
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const statusOptions = useMemo(() => {
    if (office.lifecycleStatus === "archived") {
      return [...BASE_OFFICE_STATUS_OPTIONS, { value: "archived" as const, label: "Archived" }];
    }
    return BASE_OFFICE_STATUS_OPTIONS;
  }, [office.lifecycleStatus]);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFieldErrors({ name: "Office name is required." });
      return;
    }
    setFieldErrors({});
    setFormError(null);
    try {
      await updateOffice.mutateAsync({
        officeId: office.id,
        body: {
          name: cleanName,
          location: location.trim(),
          lifecycleStatus,
        },
      });
      closeModal();
      showToast(`Office "${cleanName}" updated.`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        closeModal();
        showToast(err.message, "danger");
        return;
      }
      const mapped = extractFieldErrors(
        err,
        ["name", "location", "lifecycleStatus"],
        "Failed to update office."
      );
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-edit-office-form" onSubmit={(e) => void handleSave(e)}>
          <Stack direction="vertical" gap="4">
            {formError ? (
              <Alert variant="danger" title="Update failed" description={formError} />
            ) : null}
            <Input
              label="Office Name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: "" }));
              }}
              error={fieldErrors.name}
            />
            <Input
              label="Location / Address"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              error={fieldErrors.location}
            />
            <Select
              label="Office Status"
              value={lifecycleStatus}
              onChange={(e) => setLifecycleStatus(e.target.value as OfficeLifecycleStatus)}
              options={statusOptions}
              error={fieldErrors.lifecycleStatus}
            />
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={updateOffice.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-edit-office-form"
          variant="primary"
          loading={updateOffice.isPending}
        >
          Save Changes
        </Button>
      </div>
    </>
  );
}
