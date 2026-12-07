"use client";

import React, { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button } from "@/components/ui";
import { routes } from "@/lib/routes";
import {
  CreateOfficeModalContent,
  CreateTenantModalContent,
  EditTenantModalContent,
  OwnerProfileModalContent,
} from "./TenantModals";

/**
 * TEMPORARY BRIDGE (#16): the All Tenants row actions still run on the old-store
 * `TenantModals` until their own refactor issue. The list itself reads the API; the ids are
 * the same in both. Delete this file when the actions move to API mutations.
 *
 * Mock mode only: with NEXT_PUBLIC_API_MODE=http the real API's records are not in the store,
 * so every action here (Create Tenant aside) shows a "not in the prototype store" toast.
 *
 * After a modal writes through `mutate()`, `ApiProvider` sees the DataStore change and
 * refreshes the tenant queries; nothing here needs to invalidate.
 */

export interface TenantRef {
  id: string;
  name: string;
}

export function useLegacyTenantActions() {
  const router = useRouter();
  const { store, version, mutate } = useQrewStore();
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  // `store` is the same object across writes; `version` changes on every write.
  const storeTenants = useMemo(
    () => (version >= 0 ? store.getTenants() : []),
    [store, version]
  );

  const resolveTenant = useCallback(
    (tenant: TenantRef): string | null => {
      if (storeTenants.some((t) => t.id === tenant.id)) return tenant.id;
      showToast(
        `"${tenant.name}" is not in the prototype store, so this action is unavailable here.`,
        "warning"
      );
      return null;
    },
    [storeTenants, showToast]
  );

  const openCreateTenant = useCallback(() => {
    openModal({
      title: "Create New Tenant Organization",
      content: <CreateTenantModalContent onCancel={closeModal} />,
    });
  }, [openModal, closeModal]);

  const openEditTenant = useCallback(
    (tenant: TenantRef) => {
      const tenantId = resolveTenant(tenant);
      if (!tenantId) return;
      openModal({
        title: `Edit Tenant: ${tenant.name}`,
        content: <EditTenantModalContent tenantId={tenantId} onCancel={closeModal} />,
      });
    },
    [resolveTenant, openModal, closeModal]
  );

  const openOwnerProfile = useCallback(
    (tenant: TenantRef) => {
      const tenantId = resolveTenant(tenant);
      if (!tenantId) return;
      openModal({
        title: `Organization Information: ${tenant.name}`,
        body: <OwnerProfileModalContent tenantId={tenantId} />,
        footer: (
          <Button variant="secondary" onClick={closeModal}>
            Close
          </Button>
        ),
      });
    },
    [resolveTenant, openModal, closeModal]
  );

  const openCreateOffice = useCallback(
    (tenant: TenantRef) => {
      const tenantId = resolveTenant(tenant);
      if (!tenantId) return;
      openModal({
        title: `Create Office for ${tenant.name}`,
        content: <CreateOfficeModalContent tenantId={tenantId} onCancel={closeModal} />,
      });
    },
    [resolveTenant, openModal, closeModal]
  );

  const suspendTenant = useCallback(
    (tenant: TenantRef) => {
      const tenantId = resolveTenant(tenant);
      if (!tenantId) return;
      confirmDialog({
        title: "Suspend Organization",
        message: `Are you sure you want to suspend organization "${tenant.name}"? Suspended organizations are moved to the Archive and cannot access operational workspaces.`,
        confirmText: "Suspend & Move to Archive",
        confirmClass: "btn-danger",
        onConfirm: () => {
          mutate((s) => s.updateTenant(tenantId, { status: "Suspended" }));
          showToast(`Organization "${tenant.name}" suspended and moved to Archive.`, "info");
          router.push(routes.platform("archive"));
        },
      });
    },
    [resolveTenant, confirmDialog, mutate, showToast, router]
  );

  /** Office Config link for an API office, or null when it is not in the store. */
  const officeConfigHref = useCallback(
    (tenantId: string, officeId: string): string | null => {
      const tenant = storeTenants.find((t) => t.id === tenantId);
      const office = tenant && store.getOfficesByTenant(tenantId).find((o) => o.id === officeId);
      return office ? routes.officeConfig(tenant.slug, office.slug, "overview") : null;
    },
    [storeTenants, store]
  );

  return {
    openCreateTenant,
    openEditTenant,
    openOwnerProfile,
    openCreateOffice,
    suspendTenant,
    officeConfigHref,
  };
}
