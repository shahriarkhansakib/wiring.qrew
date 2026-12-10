"use client";

import { useState } from "react";
import {
  isApiError,
  useOfficeConfigPreview,
  useOfficeConfigWorkspace,
  usePublishOfficeConfig,
  useResetOfficeConfig,
  useSaveOfficeConfigDraft,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { OfficeConfigurablePageId, OfficePageConfigDto } from "@/contracts";
import { handleOfficeConfigMutationError } from "./OfficeConfigStateGuard";
import { buildConfigPreviewModal, buildRenameWarningModal } from "./OfficeSectionModals";
import {
  findRenamedFields,
  getEffectiveWorkspace,
  hasPageConfigChanges,
} from "./office-section-config-meta";

interface LocalPageDraft {
  version: number;
  page: OfficePageConfigDto;
}

export function useOfficeSectionConfig(officeId: string, pageId: OfficeConfigurablePageId) {
  const { showToast, confirmDialog, openModal, closeModal } = useUiFeedback();
  const workspaceQuery = useOfficeConfigWorkspace(officeId);
  const previewQuery = useOfficeConfigPreview(officeId, Boolean(workspaceQuery.data));
  const saveDraftMutation = useSaveOfficeConfigDraft(officeId);
  const publishMutation = usePublishOfficeConfig(officeId);
  const resetMutation = useResetOfficeConfig(officeId);

  const [localDraft, setLocalDraft] = useState<LocalPageDraft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflictBanner, setConflictBanner] = useState<string | null>(null);

  const serverData = workspaceQuery.data;
  const isBusy =
    saveDraftMutation.isPending || publishMutation.isPending || resetMutation.isPending;

  const publishedPage = serverData ? serverData.published.pages[pageId] : null;
  const baselinePage = serverData ? getEffectiveWorkspace(serverData).pages[pageId] : null;
  const versionDrift = Boolean(serverData && localDraft && localDraft.version !== serverData.version);
  const draftPage = localDraft ? localDraft.page : baselinePage;
  const hasLocalChanges =
    draftPage && baselinePage ? hasPageConfigChanges(draftPage, baselinePage) : false;
  const hasServerDraft = Boolean(
    serverData &&
      baselinePage &&
      publishedPage &&
      serverData.status === "draft" &&
      hasPageConfigChanges(baselinePage, publishedPage)
  );
  const renamedFields =
    publishedPage && draftPage ? findRenamedFields(publishedPage.fields, draftPage.fields) : [];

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

  function updatePage(
    updater: Partial<OfficePageConfigDto> | ((current: OfficePageConfigDto) => OfficePageConfigDto)
  ) {
    if (!serverData || !baselinePage) return;
    setLocalDraft((prev) => {
      const current = prev ? prev.page : structuredClone(baselinePage);
      const nextPage =
        typeof updater === "function"
          ? updater(structuredClone(current))
          : {
              ...current,
              ...updater,
              actions: updater.actions
                ? { ...current.actions, ...updater.actions }
                : current.actions,
              lists: updater.lists ? { ...current.lists, ...updater.lists } : current.lists,
            };
      return { version: prev ? prev.version : serverData.version, page: nextPage };
    });
  }

  function handleDiscardFieldRenames() {
    if (!publishedPage) return;
    updatePage((current) => ({
      ...current,
      fields: current.fields.map((field) => {
        const prev = publishedPage.fields.find((s) => s.key === field.key);
        return prev ? { ...field, label: prev.label } : field;
      }),
    }));
    showToast("Field name changes discarded.", "info");
  }

  async function handleSaveDraft() {
    if (!serverData || !draftPage) return;
    setFormError(null);
    setFieldErrors({});
    try {
      await saveDraftMutation.mutateAsync({
        pageId,
        page: draftPage,
        expectedVersion: localDraft?.version ?? serverData.version,
      });
      clearFeedback();
      showToast(`${draftPage.sidebarLabel} draft saved.`, "success");
    } catch (err) {
      handleOfficeConfigMutationError(err, "Failed to save section draft.", errorHandlers);
    }
  }

  async function executePublish(confirmClearRenamedFields: boolean) {
    if (!serverData || !draftPage) return;
    setFormError(null);
    setFieldErrors({});
    try {
      const res = await publishMutation.mutateAsync({
        pageId,
        page: draftPage,
        confirmClearRenamedFields,
        expectedVersion: localDraft?.version ?? serverData.version,
      });
      clearFeedback();
      if (confirmClearRenamedFields && renamedFields.length > 0) {
        showToast(
          `Published ${renamedFields.length} renamed field(s) and cleared ${res.clearedFieldsCount} record(s).`,
          "warning"
        );
      } else {
        showToast(`${draftPage.sidebarLabel} configuration published.`, "success");
      }
    } catch (err) {
      if (
        isApiError(err) &&
        err.status === 409 &&
        err.code === "OFFICE_CONFIG_RENAME_CONFIRMATION_REQUIRED" &&
        !confirmClearRenamedFields
      ) {
        openRenameWarningModal();
        return;
      }
      handleOfficeConfigMutationError(err, "Failed to publish section configuration.", errorHandlers);
    }
  }

  function openRenameWarningModal() {
    if (!serverData) return;
    openModal(
      buildRenameWarningModal({
        officeName: serverData.office.name,
        renamedFields,
        onDiscard: () => {
          closeModal();
          handleDiscardFieldRenames();
        },
        onConfirm: () => {
          closeModal();
          void executePublish(true);
        },
      })
    );
  }

  function handlePublishClick() {
    if (!serverData || !draftPage) return;
    if (renamedFields.length > 0) {
      openRenameWarningModal();
      return;
    }
    confirmDialog({
      title: `Publish ${draftPage.sidebarLabel} Config`,
      message: `Apply your configuration changes to "${draftPage.title}" in ${serverData.office.name}?`,
      confirmText: "Publish Changes",
      confirmClass: "btn-primary",
      showDoNotAskAgain: false,
      onConfirm: () => {
        void executePublish(false);
      },
    });
  }

  function handleOpenPreview() {
    openModal(buildConfigPreviewModal(previewQuery.data, closeModal));
  }

  async function handleDiscard() {
    setFormError(null);
    setFieldErrors({});
    setConflictBanner(null);
    if (serverData && serverData.status === "draft") {
      try {
        await resetMutation.mutateAsync({ scope: "draft", expectedVersion: serverData.version });
        clearFeedback();
        showToast("Draft discarded.", "info");
      } catch (err) {
        handleOfficeConfigMutationError(err, "Failed to discard draft.", errorHandlers);
      }
      return;
    }
    setLocalDraft(null);
    showToast("Unsaved changes discarded.", "info");
  }

  function handleResetPage() {
    if (!serverData || !draftPage) return;
    confirmDialog({
      title: `Reset ${draftPage.sidebarLabel} Config`,
      message: `Restore default titles, fields, actions, and options for "${draftPage.title}" in ${serverData.office.name}?`,
      confirmText: "Reset Page",
      confirmClass: "btn-danger",
      showDoNotAskAgain: false,
      onConfirm: () => {
        void (async () => {
          try {
            await resetMutation.mutateAsync({
              scope: "page",
              pageId,
              expectedVersion: serverData.version,
            });
            clearFeedback();
            showToast(`${draftPage.sidebarLabel} configuration reset to defaults.`, "success");
          } catch (err) {
            handleOfficeConfigMutationError(
              err,
              "Failed to reset section configuration.",
              errorHandlers
            );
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
    publishedPage,
    draftPage,
    hasLocalChanges,
    hasServerDraft,
    renamedFields,
    versionDrift,
    isBusy,
    formError,
    setFormError,
    fieldErrors,
    conflictBanner,
    clearFeedback,
    updatePage,
    handleDiscardFieldRenames,
    handleSaveDraft,
    handlePublishClick,
    handleOpenPreview,
    handleDiscard,
    handleResetPage,
  };
}
