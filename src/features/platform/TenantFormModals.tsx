"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCreateTenant,
  useCreateTenantOffice,
  useSubscriptionPlans,
  useUpdateTenant,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Modal, Select, Stack } from "@/components/ui";
import type { PlatformTenantListItemDto, TenantLifecycleStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { terms } from "@/lib/terms";
import styles from "./PlatformModals.module.css";

const LIFECYCLE_OPTIONS: Array<{ value: TenantLifecycleStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "expired", label: "Expired" },
  { value: "pending", label: "Pending" },
  { value: "suspended", label: "Suspended" },
  { value: "cancelled", label: "Cancelled" },
];

function errorMessage(err: unknown, fallback: string): string {
  if (isApiError(err)) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

export function CreateTenantModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const plansQuery = useSubscriptionPlans();
  const createMutation = useCreateTenant();
  const plans = useMemo(() => plansQuery.data?.items ?? [], [plansQuery.data]);

  const [name, setName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [planKey, setPlanKey] = useState("Enterprise");
  const [lifecycleStatus, setLifecycleStatus] = useState<TenantLifecycleStatus>("active");
  const [formError, setFormError] = useState<string | null>(null);

  const planOptions = useMemo(() => {
    if (plans.length === 0) return [{ value: "Enterprise", label: "Enterprise" }];
    return plans.map((p) => ({
      value: p.key,
      label: `${p.name}${p.isCustom ? " (Custom)" : ""} — ${formatMoney(p.monthlyPriceMinor, p.currency)}/mo`,
    }));
  }, [plans]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanOwner = ownerName.trim();
    const cleanEmail = ownerEmail.trim();
    if (!cleanName || !cleanOwner || !cleanEmail) {
      setFormError("Please fill out all required fields.");
      return;
    }
    setFormError(null);
    try {
      const created = await createMutation.mutateAsync({
        name: cleanName,
        ownerName: cleanOwner,
        ownerEmail: cleanEmail,
        planKey,
        lifecycleStatus,
      });
      showToast(`Tenant "${created.name}" created.`, "success");
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, "Failed to create tenant."));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create New Tenant Organization"
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="platform-create-tenant-form"
            variant="primary"
            loading={createMutation.isPending}
          >
            Create Tenant
          </Button>
        </div>
      }
    >
      <form id="platform-create-tenant-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          <Alert
            variant="info"
            title="Separation of Duties"
            description="The tenant owner is automatically provisioned as Tenant Admin. A Platform Owner cannot be assigned as a Tenant Owner or Tenant Admin."
          />
          {formError ? <Alert variant="danger" title="Could not create tenant" description={formError} /> : null}
          <Input
            label="Tenant / Organization Name"
            required
            placeholder="e.g. Acme Corporation"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setFormError(null);
            }}
            hint="A unique slug namespace will be established for this tenant."
          />
          <Input
            label="Owner Full Name"
            required
            placeholder="e.g. Sarah Jenkins"
            value={ownerName}
            onChange={(e) => {
              setOwnerName(e.target.value);
              setFormError(null);
            }}
          />
          <Input
            label="Owner Email"
            type="email"
            required
            placeholder="e.g. sarah@acme.com"
            value={ownerEmail}
            onChange={(e) => {
              setOwnerEmail(e.target.value);
              setFormError(null);
            }}
          />
          <Select
            label="Subscription Plan"
            value={planKey}
            onChange={(e) => setPlanKey(e.target.value)}
            options={planOptions}
          />
          <Select
            label="Initial Status"
            value={lifecycleStatus}
            onChange={(e) => setLifecycleStatus(e.target.value as TenantLifecycleStatus)}
            options={LIFECYCLE_OPTIONS}
          />
        </Stack>
      </form>
    </Modal>
  );
}

export function EditTenantModal({
  tenant,
  onClose,
}: {
  tenant: PlatformTenantListItemDto;
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const plansQuery = useSubscriptionPlans();
  const updateMutation = useUpdateTenant();
  const plans = useMemo(() => plansQuery.data?.items ?? [], [plansQuery.data]);

  const [planKey, setPlanKey] = useState(tenant.planKey || "Enterprise");
  const [lifecycleStatus, setLifecycleStatus] = useState<TenantLifecycleStatus>(
    tenant.lifecycleStatus ?? tenant.status
  );
  const [formError, setFormError] = useState<string | null>(null);

  const planOptions = useMemo(() => {
    if (plans.length === 0) return [{ value: planKey, label: planKey }];
    return plans.map((p) => ({
      value: p.key,
      label: `${p.name}${p.isCustom ? " (Custom)" : ""} — ${formatMoney(p.monthlyPriceMinor, p.currency)}/mo`,
    }));
  }, [plans, planKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    try {
      await updateMutation.mutateAsync({
        tenantId: tenant.id,
        body: { planKey, lifecycleStatus },
      });
      showToast(`Tenant "${tenant.name}" updated.`, "success");
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, "Failed to update tenant."));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit Tenant: ${tenant.name}`}
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={onClose} disabled={updateMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="platform-edit-tenant-form"
            variant="primary"
            loading={updateMutation.isPending}
          >
            Save Changes
          </Button>
        </div>
      }
    >
      <form id="platform-edit-tenant-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {formError ? <Alert variant="danger" title="Update failed" description={formError} /> : null}
          <Input
            label="Tenant Name"
            value={tenant.name}
            readOnly
            disabled
            hint="Tenant organization name cannot be edited here."
          />
          <Select
            label="Subscription Plan"
            value={planKey}
            onChange={(e) => setPlanKey(e.target.value)}
            options={planOptions}
            hint="Selected subscription tier and operational entitlements."
          />
          <Select
            label="Tenant Status"
            value={lifecycleStatus}
            onChange={(e) => setLifecycleStatus(e.target.value as TenantLifecycleStatus)}
            options={LIFECYCLE_OPTIONS}
          />
        </Stack>
      </form>
    </Modal>
  );
}

export function CreateOfficeModal({
  tenant,
  onClose,
}: {
  tenant: PlatformTenantListItemDto;
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const createOfficeMutation = useCreateTenantOffice();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError("Office name is required.");
      return;
    }
    setFormError(null);
    try {
      const created = await createOfficeMutation.mutateAsync({
        tenantId: tenant.id,
        body: { name: cleanName, location: location.trim() || undefined },
      });
      showToast(`Office "${created.name}" created under ${tenant.name}.`, "success");
      onClose();
    } catch (err) {
      setFormError(errorMessage(err, "Failed to create office."));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Create Office for ${tenant.name}`}
      footer={
        <div className={styles.footerActions}>
          <Button variant="secondary" onClick={onClose} disabled={createOfficeMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="platform-create-office-form"
            variant="primary"
            loading={createOfficeMutation.isPending}
          >
            Create Office
          </Button>
        </div>
      }
    >
      <form id="platform-create-office-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {formError ? <Alert variant="danger" title="Could not create office" description={formError} /> : null}
          <Input
            label={`${terms.Office} Name`}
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
    </Modal>
  );
}
