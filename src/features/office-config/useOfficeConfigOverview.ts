"use client";

import { useState } from "react";
import {
  isApiError,
  useOfficeConfigWorkspace,
  usePublishOfficeConfig,
  useResetOfficeConfig,
  useSaveOfficeConfigDraft,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { OfficeFacilityConfigDto, OfficeWorkspaceConfigDto } from "@/contracts";
import { handleOfficeConfigMutationError } from "./OfficeConfigStateGuard";
import {
  extractPageVisibilityMap,
  getEffectiveFacility,
  getEffectiveWorkspace,
  hasOverviewConfigChanges,
} from "./office-section-config-meta";
import { useTerms } from "@/lib/terms";

interface LocalOverviewDraft {
  version: number;
  ws: OfficeWorkspaceConfigDto;
  facility: OfficeFacilityConfigDto;
}

export function useOfficeConfigOverview(officeId: string) {
  const terms = useTerms();
  const { showToast, confirmDialog } = useUiFeedback();
  const workspaceQuery = useOfficeConfigWorkspace(officeId);
  const saveDraftMutation = useSaveOfficeConfigDraft(officeId);
  const publishMutation = usePublishOfficeConfig(officeId);
  const resetMutation = useResetOfficeConfig(officeId);

  const [localDraft, setLocalDraft] = useState<LocalOverviewDraft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const serverData = workspaceQuery.data;
  const isBusy =
    saveDraftMutation.isPending || publishMutation.isPending || resetMutation.isPending;

  const baselineWs = serverData ? getEffectiveWorkspace(serverData) : null;
  const baselineFacility = serverData ? getEffectiveFacility(serverData) : null;
  const versionDrift = Boolean(serverData && localDraft && localDraft.version !== serverData.version);
  const draftWsConfig = localDraft ? localDraft.ws : baselineWs;
  const draftFacility = localDraft ? localDraft.facility : baselineFacility;
  const hasLocalChanges =
    draftWsConfig && baselineWs && draftFacility && baselineFacility
      ? hasOverviewConfigChanges(draftWsConfig, baselineWs, draftFacility, baselineFacility)
      : false;

  function patchWs(updater: (prev: OfficeWorkspaceConfigDto) => OfficeWorkspaceConfigDto) {
    if (!serverData || !baselineWs || !baselineFacility) return;
    setLocalDraft((prev) => {
      const ws = prev ? prev.ws : structuredClone(baselineWs);
      const facility = prev ? prev.facility : structuredClone(baselineFacility);
      return { version: prev ? prev.version : serverData.version, ws: updater(ws), facility };
    });
  }

  function patchFacility(updater: (prev: OfficeFacilityConfigDto) => OfficeFacilityConfigDto) {
    if (!serverData || !baselineWs || !baselineFacility) return;
    setLocalDraft((prev) => {
      const ws = prev ? prev.ws : structuredClone(baselineWs);
      const facility = prev ? prev.facility : structuredClone(baselineFacility);
      return { version: prev ? prev.version : serverData.version, ws, facility: updater(facility) };
    });
  }

  function clearFeedback() {
    setLocalDraft(null);
    setFormError(null);
    setFieldErrors({});
    setConflictBanner(null);
  }

  const errorHandlers = {
    setFieldErrors,
    setFormError,
    setConflictBanner,
    onNotFound: (msg: string) => {
      showToast(msg, "danger");
      void workspaceQuery.refetch();
    },
  };

  function buildPayload() {
    if (!serverData || !draftWsConfig || !draftFacility) return null;
    return {
      mode: draftWsConfig.mode,
      currencyCode: draftWsConfig.currencyCode,
      facility: {
        code: draftFacility.code,
        tier: draftFacility.tier,
        operatingHours: draftFacility.operatingHours,
        primaryContact: draftFacility.primaryContact,
      },
      pageVisibility: extractPageVisibilityMap(draftWsConfig),
      expectedVersion: localDraft?.version ?? serverData.version,
    };
  }

  async function handleSaveDraft() {
    const payload = buildPayload();
    if (!payload) return;
    setFormError(null);
    setFieldErrors({});
    try {
      await saveDraftMutation.mutateAsync(payload);
      clearFeedback();
      showToast("Draft configuration saved.", "success");
    } catch (err) {
      handleOfficeConfigMutationError(err, "Failed to save configuration draft.", errorHandlers);
    }
  }

  async function executePublish(confirmClearRenamedFields: boolean) {
    const payload = buildPayload();
    if (!payload) return;
    setFormError(null);
    setFieldErrors({});
    try {
      await publishMutation.mutateAsync({ ...payload, confirmClearRenamedFields });
      clearFeedback();
      showToast(`${terms.Office} overview configuration published.`, "success");
    } catch (err) {
      if (
        isApiError(err) &&
        err.status === 409 &&
        err.code === "OFFICE_CONFIG_RENAME_CONFIRMATION_REQUIRED" &&
        !confirmClearRenamedFields
      ) {
        confirmDialog({
          title: "Confirm Renamed Field Cleanup",
          message:
            "This draft includes renamed fields on configured pages. Publishing will clear existing stored values for those renamed fields. Continue?",
          confirmText: "Publish & Clear",
          confirmClass: "btn-danger",
          showDoNotAskAgain: false,
          onConfirm: () => {
            void executePublish(true);
          },
        });
        return;
      }
      handleOfficeConfigMutationError(err, `Failed to publish ${terms.office} configuration.`, errorHandlers);
    }
  }

  function handlePublishClick() {
    if (!serverData) return;
    confirmDialog({
      title: `Publish ${terms.Office} Overview Config`,
      message: `Publish workspace mode, currency, page visibility, and facility changes to "${serverData.office.name}"?`,
      confirmText: "Publish Changes",
      confirmClass: "btn-primary",
      showDoNotAskAgain: false,
      onConfirm: () => {
        void executePublish(false);
      },
    });
  }

  async function handleDiscard() {
    setFormError(null);
    setFieldErrors({});
    setConflictBanner(null);
    if (serverData && serverData.status === "draft") {
      try {
        await resetMutation.mutateAsync({ scope: "draft", expectedVersion: serverData.version });
        clearFeedback();
        showToast("Draft discarded and reverted to published configuration.", "info");
      } catch (err) {
        handleOfficeConfigMutationError(err, "Failed to discard draft.", errorHandlers);
      }
      return;
    }
    setLocalDraft(null);
    showToast("Unsaved changes discarded.", "info");
  }

  function handleResetAll() {
    if (!serverData) return;
    confirmDialog({
      title: `Reset ${terms.Office} Configuration`,
      message: `Reset all page titles, fields, options, and visibility settings for "${serverData.office.name}" back to defaults?`,
      confirmText: "Reset All",
      confirmClass: "btn-danger",
      showDoNotAskAgain: false,
      onConfirm: () => {
        void (async () => {
          try {
            await resetMutation.mutateAsync({ scope: "all", expectedVersion: serverData.version });
            clearFeedback();
            showToast(`${terms.Office} configuration reset to defaults.`, "success");
          } catch (err) {
            handleOfficeConfigMutationError(err, `Failed to reset ${terms.office} configuration.`, errorHandlers);
          }
        })();
      },
    });
  }

  return {
    workspaceQuery,
    saveDraftMutation,
    publishMutation,
    serverData,
    draftWsConfig,
    draftFacility,
    hasLocalChanges,
    hasServerDraft: serverData?.status === "draft",
    versionDrift,
    isBusy,
    formError,
    setFormError,
    fieldErrors,
    conflictBanner,
    patchWs,
    patchFacility,
    clearFeedback,
    handleSaveDraft,
    handlePublishClick,
    handleDiscard,
    handleResetAll,
  };
}
