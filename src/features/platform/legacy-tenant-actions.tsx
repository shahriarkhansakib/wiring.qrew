"use client";

import React, { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button } from "@/components/ui";
import { routes } from "@/lib/routes";
import { uuidToLegacyId } from "@/mocks/ids";
import {
  CreateOfficeModalContent,
  CreateTenantModalContent,
  EditTenantModalContent,
  OwnerProfileModalContent,
} from "./TenantModals";

/**
 * TEMPORARY BRIDGE (#16): the All Tenants row actions still run on the old-store
 * `TenantModals` until their own refactor issue. The list itself reads the API, whose ids
 * are UUIDs, so this hook resolves them back to legacy store ids through `src/mocks/ids.ts`
 * (the only id converter). Delete this file when the actions move to API mutations.
 *
 * Mock mode only: with NEXT_PUBLIC_API_MODE=http the real API's UUIDs are not in the store,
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
  const legacyTenantIds = useMemo(
    () => (version >= 0 ? store.getTenants().map((t) => t.id) : []),
    [store, version]
  );

  const resolveTenant = useCallback(
    (tenant: TenantRef): string | null => {
      const legacyId = uuidToLegacyId(tenant.id, legacyTenantIds);
      if (!legacyId) {
        showToast(
          `"${tenant.name}" is not in the prototype store, so this action is unavailable here.`,
          "warning"
        );
      }
      return legacyId;
    },
    [legacyTenantIds, showToast]
  );

  const openCreateTenant = useCallback(() => {
    openModal({
      title: "Create New Tenant Organization",
      content: <CreateTenantModalContent onCancel={closeModal} />,
    });
  }, [openModal, closeModal]);

  const openEditTenant = useCallback(
    (tenant: TenantRef) => {
      const legacyId = resolveTenant(tenant);
      if (!legacyId) return;
      openModal({
        title: `Edit Tenant: ${tenant.name}`,
        content: <EditTenantModalContent tenantId={legacyId} onCancel={closeModal} />,
      });
    },
    [resolveTenant, openModal, closeModal]
  );

  const openOwnerProfile = useCallback(
    (tenant: TenantRef) => {
      const legacyId = resolveTenant(tenant);
      if (!legacyId) return;
      openModal({
        title: `Organization Information: ${tenant.name}`,
        body: <OwnerProfileModalContent tenantId={legacyId} />,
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
      const legacyId = resolveTenant(tenant);
      if (!legacyId) return;
      openModal({
        title: `Create Office for ${tenant.name}`,
        content: <CreateOfficeModalContent tenantId={legacyId} onCancel={closeModal} />,
      });
    },
    [resolveTenant, openModal, closeModal]
  );

  const suspendTenant = useCallback(
    (tenant: TenantRef) => {
      const legacyId = resolveTenant(tenant);
      if (!legacyId) return;
      confirmDialog({
        title: "Suspend Organization",
        message: `Are you sure you want to suspend organization "${tenant.name}"? Suspended organizations are moved to the Archive and cannot access operational workspaces.`,
        confirmText: "Suspend & Move to Archive",
        confirmClass: "btn-danger",
        onConfirm: () => {
          mutate((s) => s.updateTenant(legacyId, { status: "Suspended" }));
          showToast(`Organization "${tenant.name}" suspended and moved to Archive.`, "info");
          router.push(routes.platform("archive"));
        },
      });
    },
    [resolveTenant, confirmDialog, mutate, showToast, router]
  );

  /** Office Config link for an API office, or null when the ids are not in the store. */
  const officeConfigHref = useCallback(
    (tenantId: string, officeId: string): string | null => {
      const legacyTenantId = uuidToLegacyId(tenantId, legacyTenantIds);
      if (!legacyTenantId) return null;
      const legacyOfficeId = uuidToLegacyId(
        officeId,
        store.getOfficesByTenant(legacyTenantId).map((o) => o.id)
      );
      return legacyOfficeId ? routes.officeConfig(legacyTenantId, legacyOfficeId, "overview") : null;
    },
    [legacyTenantIds, store]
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
