"use client";

import React from "react";
import { Alert, Button } from "@/components/ui";
import { FileDetailsGrid } from "./FileDetailsGrid";
import { cloneTemplate } from "./header-grid";
import { InvoiceStudioFormulaBar, InvoiceStudioHeader } from "./InvoiceStudioHeader";
import { InvoiceStudioSections } from "./InvoiceStudioSections";
import { TemplateDirectory } from "./TemplateDirectory";
import { TokenPoolSidebar } from "./TokenPoolSidebar";
import { useInvoiceTemplateStudio } from "./useInvoiceTemplateStudio";
import styles from "./InvoiceTemplates.module.css";

interface InvoiceTemplatesViewProps {
  officeId: string;
  tenantId: string;
}

export function InvoiceTemplatesView({ officeId, tenantId }: InvoiceTemplatesViewProps) {
  const studio = useInvoiceTemplateStudio(officeId);

  if (!studio.activeTemplate) {
    return (
      <TemplateDirectory
        officeId={officeId}
        tenantId={tenantId}
        onOpenStudio={studio.handleOpenStudio}
      />
    );
  }

  const activeTemplate = studio.activeTemplate;

  return (
    <div className={styles.studioShell}>
      <InvoiceStudioHeader
        template={activeTemplate}
        sidebarOpen={studio.sidebarOpen}
        isSaving={studio.isSaving}
        onBack={() => {
          studio.setActiveTemplate(null);
          studio.setSelectedCell(null);
          studio.setSaveError(null);
        }}
        onChangeName={(val) =>
          studio.setActiveTemplate((prev) => (prev ? { ...prev, name: val } : prev))
        }
        onBlurName={(trimmed) =>
          studio.setActiveTemplate((prev) => (prev ? { ...prev, name: trimmed } : prev))
        }
        onToggleSidebar={() => studio.setSidebarOpen((prev) => !prev)}
        onPreview={studio.handleOpenPreview}
        onSave={() => void studio.handleSaveTemplate()}
      />

      <div className={styles.studioBody}>
        <main className={styles.studioMainCanvas}>
          {studio.saveError ? (
            <Alert
              variant="danger"
              title={studio.saveError.forbidden ? "Access denied" : "Unable to save template"}
              description={studio.saveError.message}
              action={
                studio.saveError.forbidden ? undefined : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void studio.handleSaveTemplate()}
                  >
                    Retry
                  </Button>
                )
              }
            />
          ) : null}

          <FileDetailsGrid
            template={activeTemplate}
            onChangeTemplate={studio.setActiveTemplate}
            onOpenAddFieldModal={studio.handleOpenAddFieldModal}
          />

          <InvoiceStudioFormulaBar
            formulaBarRef={studio.formulaBarRef}
            tokenLabel={studio.selectedCellMeta.tokenLabel}
            formulaDraft={studio.formulaDraft}
            hasSelectedCell={studio.selectedCell !== null}
            onChangeDraft={studio.setFormulaDraft}
            onCommit={(eq) => {
              const err = studio.commitFormula(eq);
              if (err) studio.showToast(err, "danger");
            }}
            onCancelSelection={() => {
              studio.setSelectedCell(null);
              studio.setFormulaDraft("");
            }}
            onBlurCommit={() => {
              if (!studio.selectedCell) return;
              const clean = studio.formulaDraft.trim();
              if (clean !== (studio.selectedCellMeta.equation || "")) {
                const err = studio.commitFormula(clean || "0");
                if (err) studio.showToast(err, "danger");
              }
            }}
          />

          <InvoiceStudioSections
            template={activeTemplate}
            evaluatedTokens={studio.evaluatedTokens}
            selectedCell={studio.selectedCell}
            draggedRow={studio.draggedRow}
            draggedPremade={studio.draggedPremade}
            dropTargetRowId={studio.dropTargetRowId}
            dropTargetSecId={studio.dropTargetSecId}
            onChangeTemplate={studio.setActiveTemplate}
            onSelectCell={studio.handleSelectCell}
            onOpenAddSectionModal={studio.handleOpenAddSectionModal}
            onOpenAddRowModal={studio.handleOpenAddRowModal}
            onOpenAddChargeModal={studio.handleOpenAddChargeModal}
            onRenameToken={studio.handleRenameToken}
            onOpenFormulaModal={studio.handleOpenFormulaModal}
            onInsertPremadeItem={studio.insertPremadeItemIntoSection}
            onMoveRowAcrossSections={studio.moveRowAcrossSections}
            onSetDraggedRow={studio.setDraggedRow}
            onSetDraggedPremade={studio.setDraggedPremade}
            onSetDropTargetRowId={studio.setDropTargetRowId}
            onSetDropTargetSecId={studio.setDropTargetSecId}
            onDeleteSectionConfirm={(secId, secTitle, subtotalToken) => {
              studio.confirmDialog({
                title: "Delete Section",
                message: `Delete "${secTitle}" and its deliverables?`,
                confirmText: "Delete Section",
                confirmClass: "btn-danger",
                onConfirm: () => {
                  const next = cloneTemplate(activeTemplate);
                  next.sections = next.sections.filter((s) => s.id !== secId);
                  if (subtotalToken && next.grandTotal?.equation) {
                    const eq = next.grandTotal.equation.trim();
                    if (eq.startsWith("=")) {
                      const terms = eq
                        .slice(1)
                        .split("+")
                        .map((p) => p.trim())
                        .filter(Boolean);
                      if (terms.length > 0 && terms.every((t) => /^[A-Z0-9_]+$/i.test(t))) {
                        const remaining = terms.filter(
                          (t) => t.toUpperCase() !== subtotalToken.toUpperCase()
                        );
                        next.grandTotal.equation =
                          remaining.length > 0 ? `= ${remaining.join(" + ")}` : "= 0";
                      }
                    }
                  }
                  studio.setActiveTemplate(next);
                },
              });
            }}
            onNotify={(msg) => studio.showToast(msg, "info")}
          />
        </main>

        <TokenPoolSidebar
          officeId={officeId}
          tenantId={tenantId}
          template={activeTemplate}
          evaluatedTokens={studio.evaluatedTokens}
          sidebarOpen={studio.sidebarOpen}
          onCloseSidebar={() => studio.setSidebarOpen(false)}
          onInsertToken={studio.handleInsertPoolToken}
          onChangeTemplate={studio.setActiveTemplate}
          onDragPremadeStart={studio.setDraggedPremade}
        />
      </div>
    </div>
  );
}
