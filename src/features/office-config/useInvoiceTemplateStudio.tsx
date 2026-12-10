"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  isApiError,
  useCreateInvoiceTemplate,
  useOfficeInvoiceTemplates,
  useUpdateInvoiceTemplate,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { useAppShell } from "@/components/shell/AppShell";
import { DAGFormulaEngine } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, PremadeDeliverable } from "@/lib/types";
import {
  cloneTemplate,
  ensureHeaderGrid,
  insertPremadeDeliverableIntoSection,
} from "./header-grid";
import {
  applyCellFormulaUpdate,
  getSelectedCellMeta,
  moveRowInTemplate,
  renameTokenInTemplate,
  toInvoiceTemplateUpdatePayload,
  type SelectedCell,
} from "./invoice-studio-helpers";
import { EditFormulaModalContent, RenameTokenModalContent } from "./TemplateFormulaModals";
import { AddHeaderFieldModalContent } from "./TemplateHeaderFieldModal";
import { PreviewTemplateModalContent } from "./TemplatePreviewModal";
import {
  AddChargeModalContent,
  AddRowModalContent,
  AddSectionModalContent,
} from "./TemplateStructureModals";

export type { SelectedCell };

export function useInvoiceTemplateStudio(officeId: string) {
  const { showToast, openModal, closeModal, confirmDialog } = useUiFeedback();
  const { setStudioMode } = useAppShell();

  const templatesQuery = useOfficeInvoiceTemplates(officeId);
  const createTemplate = useCreateInvoiceTemplate(officeId);
  const updateTemplate = useUpdateInvoiceTemplate(officeId);

  const [activeTemplate, setActiveTemplate] = useState<InvoiceTemplate | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedCell, setSelectedCell] = useState<SelectedCell | null>(null);
  const [formulaDraft, setFormulaDraft] = useState("");
  const [draggedRow, setDraggedRow] = useState<{ rowId: string; sectionId: string } | null>(null);
  const [draggedPremade, setDraggedPremade] = useState<PremadeDeliverable | null>(null);
  const [dropTargetRowId, setDropTargetRowId] = useState<string | null>(null);
  const [dropTargetSecId, setDropTargetSecId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; forbidden: boolean } | null>(null);

  const formulaBarRef = useRef<HTMLDivElement | null>(null);
  const isStudio = activeTemplate !== null;

  useEffect(() => {
    setStudioMode(isStudio);
    return () => setStudioMode(false);
  }, [isStudio, setStudioMode]);

  const evaluatedTokens = useMemo(() => {
    if (!activeTemplate) return new Map();
    const engine = new DAGFormulaEngine(activeTemplate);
    return engine.evaluateAll();
  }, [activeTemplate]);

  const selectedCellMeta = useMemo(
    () => getSelectedCellMeta(activeTemplate, selectedCell),
    [activeTemplate, selectedCell]
  );

  const handleOpenStudio = (tpl: InvoiceTemplate) => {
    const cloned = cloneTemplate(tpl);
    ensureHeaderGrid(cloned);
    setActiveTemplate(cloned);
    setSelectedCell(null);
    setFormulaDraft("");
    setSaveError(null);
  };

  const handleSelectCell = (nextSelected: SelectedCell) => {
    if (!activeTemplate) return;
    setSelectedCell(nextSelected);
    setFormulaDraft(getSelectedCellMeta(activeTemplate, nextSelected).equation);
    window.setTimeout(() => {
      const inp = formulaBarRef.current?.querySelector("input");
      inp?.focus();
      inp?.select();
    }, 0);
  };

  const commitFormula = (newEq: string): string | null => {
    if (!activeTemplate || !selectedCell) return null;
    const res = applyCellFormulaUpdate(activeTemplate, selectedCell, newEq);
    if (res.error) return res.error;
    if (res.template) setActiveTemplate(res.template);
    setFormulaDraft(newEq);
    return null;
  };

  const handleSaveTemplate = async () => {
    if (!activeTemplate) return;
    setSaveError(null);
    const toSave = cloneTemplate(activeTemplate);
    const exists = (templatesQuery.data ?? []).some((t) => t.id === toSave.id);
    try {
      if (toSave.id && exists) {
        const updated = await updateTemplate.mutateAsync({
          templateId: toSave.id,
          body: toInvoiceTemplateUpdatePayload(toSave),
        });
        setActiveTemplate(cloneTemplate(updated));
        showToast(`Template "${updated.name}" saved successfully!`, "success");
      } else {
        const created = await createTemplate.mutateAsync({
          ...toInvoiceTemplateUpdatePayload(toSave),
          name: toSave.name || "Untitled Template",
        });
        setActiveTemplate(cloneTemplate(created));
        showToast(`Template "${created.name}" created!`, "success");
      }
    } catch (err) {
      if (isApiError(err)) {
        if (err.status === 404) {
          setActiveTemplate(null);
          showToast("Template was deleted in another session.", "warning");
          return;
        }
        setSaveError({ message: err.message, forbidden: err.status === 403 });
        showToast(err.message, "danger");
      } else {
        setSaveError({ message: "Unable to save template.", forbidden: false });
        showToast("Unable to save template.", "danger");
      }
    }
  };

  const handleOpenAddFieldModal = (targetRow?: number, targetCol?: number) => {
    if (!activeTemplate) return;
    openModal({
      title: "Add File Details Field",
      content: (
        <AddHeaderFieldModalContent
          template={activeTemplate}
          targetRow={targetRow}
          targetCol={targetCol}
          onCancel={closeModal}
          onAdd={(nextTpl, label) => {
            setActiveTemplate(nextTpl);
            closeModal();
            showToast(`Header field "${label}" added.`, "success");
          }}
        />
      ),
    });
  };

  const handleOpenAddSectionModal = (insertBeforeId: string | null = null) => {
    if (!activeTemplate) return;
    openModal({
      title: "Add New Calculation Section",
      content: (
        <AddSectionModalContent
          template={activeTemplate}
          insertBeforeId={insertBeforeId}
          onCancel={closeModal}
          onAdd={(nextTpl, title) => {
            setActiveTemplate(nextTpl);
            closeModal();
            showToast(`Section "${title}" added.`, "success");
          }}
        />
      ),
    });
  };

  const handleOpenAddRowModal = (sectionId: string, sectionTitle: string) => {
    if (!activeTemplate) return;
    openModal({
      title: `Add Deliverable Row to ${sectionTitle}`,
      content: (
        <AddRowModalContent
          template={activeTemplate}
          sectionId={sectionId}
          sectionTitle={sectionTitle}
          onCancel={closeModal}
          onAdd={(nextTpl, newRow) => {
            setActiveTemplate(nextTpl);
            setSelectedCell({ type: "row", sectionId, rowId: newRow.id });
            setFormulaDraft(newRow.equation);
            closeModal();
            showToast(`Row "${newRow.name}" [${newRow.token}] added.`, "success");
          }}
        />
      ),
    });
  };

  const handleOpenAddChargeModal = (sectionId: string, sectionTitle: string) => {
    if (!activeTemplate) return;
    openModal({
      title: `Add Section Charge to ${sectionTitle}`,
      content: (
        <AddChargeModalContent
          template={activeTemplate}
          sectionId={sectionId}
          onCancel={closeModal}
          onAdd={(nextTpl, chargeName) => {
            setActiveTemplate(nextTpl);
            closeModal();
            showToast(`Charge "${chargeName}" added.`, "success");
          }}
        />
      ),
    });
  };

  const handleRenameToken = (sectionId: string, rowId: string, currentToken: string) => {
    if (!activeTemplate) return;
    openModal({
      title: `Rename Token: ${currentToken}`,
      content: (
        <RenameTokenModalContent
          currentToken={currentToken}
          onCancel={closeModal}
          onRename={(newToken) => {
            if (newToken === currentToken) {
              closeModal();
              return null;
            }
            const res = renameTokenInTemplate(
              activeTemplate,
              sectionId,
              rowId,
              currentToken,
              newToken
            );
            if (res.error) return res.error;
            if (res.template) setActiveTemplate(res.template);
            closeModal();
            showToast(`Renamed token ${currentToken} -> ${newToken}.`, "info");
            return null;
          }}
        />
      ),
    });
  };

  const handleOpenFormulaModal = (
    target: SelectedCell,
    tokenLabel: string,
    currentEquation: string
  ) => {
    setSelectedCell(target);
    setFormulaDraft(currentEquation);
    openModal({
      title: "Edit Value / Formula",
      content: (
        <EditFormulaModalContent
          tokenLabel={tokenLabel}
          initialEquation={currentEquation}
          onCancel={closeModal}
          onSave={(eq) => {
            if (!activeTemplate) return null;
            const res = applyCellFormulaUpdate(activeTemplate, target, eq);
            if (res.error) return res.error;
            if (res.template) setActiveTemplate(res.template);
            setFormulaDraft(eq);
            closeModal();
            return null;
          }}
        />
      ),
    });
  };

  const handleOpenPreview = () => {
    if (!activeTemplate) return;
    openModal({
      title: `Generated Invoice: ${activeTemplate.name} (${activeTemplate.code})`,
      content: <PreviewTemplateModalContent template={activeTemplate} onClose={closeModal} />,
    });
  };

  const insertPremadeItemIntoSection = (item: PremadeDeliverable, targetSectionId: string) => {
    if (!activeTemplate) return;
    const result = insertPremadeDeliverableIntoSection(activeTemplate, item, targetSectionId);
    if (!result) return;
    setActiveTemplate(result.template);
    showToast(`Added premade row "${item.name}" to ${result.sectionTitle}!`, "success");
  };

  const moveRowAcrossSections = (targetSectionId: string, targetRowId: string) => {
    if (!activeTemplate || !draggedRow) return;
    const next = moveRowInTemplate(activeTemplate, draggedRow, targetSectionId, targetRowId);
    if (next) setActiveTemplate(next);
  };

  const handleInsertPoolToken = (token: string) => {
    if (!selectedCell) {
      showToast(`Select a cell to apply token "${token}" to its formula.`, "info");
      return;
    }
    const nextEq = formulaDraft.trim() ? `${formulaDraft.trim()} + ${token}` : `= ${token}`;
    const cycleErr = commitFormula(nextEq);
    if (cycleErr) {
      showToast(cycleErr, "danger");
      return;
    }
    showToast(`Inserted token "${token}" into formula.`, "info");
  };

  return {
    activeTemplate,
    setActiveTemplate,
    sidebarOpen,
    setSidebarOpen,
    selectedCell,
    setSelectedCell,
    formulaDraft,
    setFormulaDraft,
    draggedRow,
    setDraggedRow,
    draggedPremade,
    setDraggedPremade,
    dropTargetRowId,
    setDropTargetRowId,
    dropTargetSecId,
    setDropTargetSecId,
    saveError,
    setSaveError,
    isSaving: updateTemplate.isPending || createTemplate.isPending,
    formulaBarRef,
    evaluatedTokens,
    selectedCellMeta,
    handleOpenStudio,
    handleSelectCell,
    commitFormula,
    handleSaveTemplate,
    handleOpenAddFieldModal,
    handleOpenAddSectionModal,
    handleOpenAddRowModal,
    handleOpenAddChargeModal,
    handleRenameToken,
    handleOpenFormulaModal,
    handleOpenPreview,
    insertPremadeItemIntoSection,
    moveRowAcrossSections,
    handleInsertPoolToken,
    confirmDialog,
    showToast,
  };
}
