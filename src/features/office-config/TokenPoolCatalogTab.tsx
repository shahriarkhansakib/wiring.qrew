"use client";

import React from "react";
import { isApiError } from "@/api";
import { Alert, Button, EmptyState, Skeleton, Stack } from "@/components/ui";
import type { InvoiceTemplate, OperationalFile, PremadeDeliverable } from "@/lib/types";
import { applyOperationalFileToTemplate } from "./header-grid";
import styles from "./TokenPoolSidebar.module.css";
import { useTerms } from "@/lib/terms";

interface TokenPoolCatalogTabProps {
  mode: "catalog" | "files";
  template: InvoiceTemplate;
  catalog: PremadeDeliverable[];
  operationalFiles: OperationalFile[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onDragPremadeStart: (item: PremadeDeliverable | null) => void;
  onApplyFile: (next: InvoiceTemplate, title: string) => void;
}

export function TokenPoolCatalogTab({
  mode,
  template,
  catalog,
  operationalFiles,
  isLoading,
  isError,
  error,
  onRetry,
  onDragPremadeStart,
  onApplyFile,
}: TokenPoolCatalogTabProps) {
  const terms = useTerms();
  if (isLoading) {
    return (
      <Stack direction="vertical" gap="3">
        <Skeleton height="64px" />
        <Skeleton height="64px" />
        <Skeleton height="64px" />
      </Stack>
    );
  }

  if (isError) {
    const isForbidden = isApiError(error) && error.status === 403;
    return (
      <Alert
        variant="danger"
        title={isForbidden ? "Access denied" : "Unable to load studio resources"}
        description={isApiError(error) ? error.message : "Failed to load resources."}
        action={
          isForbidden ? undefined : (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              Retry
            </Button>
          )
        }
      />
    );
  }

  if (mode === "catalog") {
    if (catalog.length === 0) {
      return (
        <EmptyState
          icon="file"
          size="sm"
          title="No deliverables in catalog"
          description="Premade deliverable items will appear here when configured."
        />
      );
    }

    return (
      <div className={styles.shelfWrap}>
        <div className={styles.shelfHint}>
          Drag and drop any premade deliverable row directly into a section on the canvas.
        </div>
        <div className={styles.shelfList}>
          {catalog.map((item) => (
            <div
              key={item.token}
              className={styles.catalogCard}
              draggable
              onDragStart={() => onDragPremadeStart(item)}
              onDragEnd={() => onDragPremadeStart(null)}
            >
              <div className={styles.catalogHeader}>
                <span className={styles.catalogToken}>{item.token}</span>
                <span className={styles.catalogPrice}>
                  {item.equation.startsWith("=") ? "Formula" : `$${item.equation}`}
                </span>
              </div>
              <div className={styles.catalogTitle}>{item.name}</div>
              <div className={styles.catalogFooter}>
                <span className={styles.catalogCat}>{item.category || "General"}</span>
                <span className={styles.catalogDragHint}>Drag to section</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (operationalFiles.length === 0) {
    return (
      <EmptyState
        icon="folder"
        size="sm"
        title="No operational files"
        description={`No project or product files are available in this ${terms.office}.`}
      />
    );
  }

  return (
    <div className={styles.shelfWrap}>
      <div className={styles.shelfHint}>
        Select an operational project to prepopulate header fields and live values into this
        invoice template.
      </div>
      <div className={styles.shelfList}>
        {operationalFiles.map((f) => (
          <div key={f.id} className={styles.fileCard}>
            <div className={styles.fileTitle}>{f.title}</div>
            <div className={styles.fileMeta}>
              <span>
                Code: <strong>{f.fileCode}</strong>
              </span>
              <span>Client: {f.clientName}</span>
            </div>
            {f.vesselName ? (
              <div className={styles.fileVessel}>
                <span>
                  Vessel: <strong>{f.vesselName}</strong>
                </span>
                <span>GRT: {f.grt || 0}</span>
                <span>Port: {f.portCall || "Chittagong"}</span>
              </div>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              className={styles.applyFileBtn}
              onClick={() => onApplyFile(applyOperationalFileToTemplate(template, f), f.title)}
            >
              Apply to Header Fields
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
