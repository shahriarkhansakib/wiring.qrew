"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useArchiveInvoiceTemplate,
  useCreateInvoiceTemplate,
  useDeleteInvoiceTemplate,
  useDuplicateInvoiceTemplate,
  useOfficeInvoiceTemplates,
  useSetDefaultInvoiceTemplate,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  QrewIcon,
  SegmentedPills,
  Skeleton,
  Stack,
  Toolbar,
} from "@/components/ui";
import type { InvoiceTemplate } from "@/lib/types";
import { CreateTemplateModalContent } from "./TemplateCreateModal";
import styles from "./TemplateDirectory.module.css";
import { useTerms } from "@/lib/terms";

const PAGE_DESC =
  "Build and manage reusable invoice structures, variable tokens, and formulas.";

interface TemplateDirectoryProps {
  officeId: string;
  tenantId: string;
  onOpenStudio: (template: InvoiceTemplate) => void;
}

export function TemplateDirectory({ officeId, onOpenStudio }: TemplateDirectoryProps) {
  const terms = useTerms();
  const { showToast, openModal, closeModal, confirmDialog } = useUiFeedback();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "archived">("active");
  const [actionError, setActionError] = useState<string | null>(null);

  const templatesQuery = useOfficeInvoiceTemplates(officeId);
  const createTemplate = useCreateInvoiceTemplate(officeId);
  const duplicateTemplate = useDuplicateInvoiceTemplate(officeId);
  const setDefaultTemplate = useSetDefaultInvoiceTemplate(officeId);
  const archiveTemplate = useArchiveInvoiceTemplate(officeId);
  const deleteTemplate = useDeleteInvoiceTemplate(officeId);

  const templates = useMemo(() => templatesQuery.data ?? [], [templatesQuery.data]);

  const { activeCount, archivedCount, filtered } = useMemo(() => {
    const active = templates.filter((t) => t.status !== "Archived");
    const archived = templates.filter((t) => t.status === "Archived");
    const q = searchTerm.trim().toLowerCase();
    const list = (statusFilter === "archived" ? archived : active).filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (t.description || "").toLowerCase().includes(q)
    );
    return { activeCount: active.length, archivedCount: archived.length, filtered: list };
  }, [templates, searchTerm, statusFilter]);

  const runAction = async (fn: () => Promise<void>, fallback: string) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      const msg = isApiError(err) ? err.message : fallback;
      setActionError(msg);
      showToast(msg, "danger");
    }
  };

  const handleOpenCreateModal = () => {
    setActionError(null);
    const count = templates.length + 1;
    openModal({
      title: "Create New Invoice Template",
      content: (
        <CreateTemplateModalContent
          defaultName={`Custom Template ${count}`}
          defaultCode={`INV-26-${String(count).padStart(3, "0")}`}
          onCancel={closeModal}
          onCreate={async (draftPayload) => {
            const created = await createTemplate.mutateAsync(draftPayload);
            closeModal();
            showToast(`Template "${created.name}" created!`, "success");
            onOpenStudio(created);
          }}
        />
      ),
    });
  };

  const handleDelete = (tpl: InvoiceTemplate) => {
    setActionError(null);
    confirmDialog({
      title: "Delete Template Permanently",
      message: `Are you sure you want to permanently delete template "${tpl.name}" (${tpl.code})? This action cannot be undone.`,
      confirmText: "Delete Template",
      confirmClass: "btn-danger",
      onConfirm: () =>
        void runAction(async () => {
          await deleteTemplate.mutateAsync(tpl.id);
          showToast(`Template "${tpl.name}" deleted.`, "info");
        }, "Unable to delete template."),
    });
  };

  const handleRestore = (tpl: InvoiceTemplate) =>
    void runAction(async () => {
      await archiveTemplate.mutateAsync({ templateId: tpl.id, body: { archived: false } });
      showToast(`Template "${tpl.name}" restored to Active.`, "success");
    }, "Unable to restore template.");

  const handleSetDefault = (tpl: InvoiceTemplate) =>
    void runAction(async () => {
      await setDefaultTemplate.mutateAsync(tpl.id);
      showToast(`"${tpl.name}" is now the ${terms.office} default template.`, "success");
    }, "Unable to set default template.");

  const handleDuplicate = (tpl: InvoiceTemplate) =>
    void runAction(async () => {
      const copy = await duplicateTemplate.mutateAsync(tpl.id);
      showToast(`Duplicated "${tpl.name}" as "${copy.name}".`, "success");
    }, "Unable to duplicate template.");

  const handleArchive = (tpl: InvoiceTemplate) =>
    void runAction(async () => {
      await archiveTemplate.mutateAsync({ templateId: tpl.id, body: { archived: true } });
      showToast(`Template "${tpl.name}" moved to archives.`, "info");
    }, "Unable to archive template.");

  if (templatesQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Invoice Templates" description={PAGE_DESC} />
        <Skeleton height="44px" />
        <Skeleton height="280px" />
      </Stack>
    );
  }

  if (templatesQuery.isError) {
    const err = templatesQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Invoice Templates" description={PAGE_DESC} />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : "Unable to load invoice templates"}
          description={isApiError(err) ? err.message : "An unexpected error occurred."}
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void templatesQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  return (
    <div className={styles.directoryContainer}>
      <PageHeader
        title="Invoice Templates"
        description={PAGE_DESC}
        actions={
          <Button id="btn-create-template-trigger" leftIcon={<QrewIcon name="plus" size={15} />} onClick={handleOpenCreateModal}>
            Create Template
          </Button>
        }
      />

      {actionError ? (
        <Alert
          variant="danger"
          title="Template action failed"
          description={actionError}
          action={<Button size="sm" variant="ghost" onClick={() => setActionError(null)}>Dismiss</Button>}
        />
      ) : null}

      {templates.length === 0 ? (
        <EmptyState
          icon="file"
          title="No invoice templates yet"
          description="Create your first invoice template to configure header grids, token pools, and billing formulas."
          action={
            <Button id="btn-create-template-empty" leftIcon={<QrewIcon name="plus" size={15} />} onClick={handleOpenCreateModal}>
              Create Template
            </Button>
          }
        />
      ) : (
        <>
          <Toolbar
            className={styles.filterBar}
            start={
              <div className={styles.searchWrap}>
                <Input
                  type="search"
                  id="tpl-search-input"
                  leftIcon={<QrewIcon name="search" size={15} />}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search templates by name, index, description..."
                  aria-label="Search invoice templates"
                />
              </div>
            }
            end={
              <SegmentedPills
                id="tpl-status-filter-pills"
                ariaLabel="Filter templates by status"
                activeId={statusFilter}
                options={[
                  { id: "active", label: `Active (${activeCount})` },
                  { id: "archived", label: `Archived (${archivedCount})` },
                ]}
                onChange={(next) => setStatusFilter(next === "archived" ? "archived" : "active")}
              />
            }
          />

          <div className={styles.tableWrap}>
            <table className={styles.directoryTable}>
              <thead>
                <tr>
                  <th className={styles.colName}>Template Name</th>
                  <th className={styles.colType}>Type</th>
                  <th className={styles.colIndex}>Index</th>
                  <th className={styles.colCurrency}>Default Currency</th>
                  <th>Description</th>
                  <th className={styles.colUpdated}>Last Updated</th>
                  <th className={styles.colActions}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className={styles.emptyTableCell}>
                      {statusFilter === "archived"
                        ? "No archived templates found."
                        : "No active templates match your search."}
                    </td>
                  </tr>
                ) : (
                  filtered.map((tpl) => {
                    const resolvedType = (tpl.type || tpl.tag || (tpl.isDefault ? "standard" : "custom"))
                      .toLowerCase()
                      .includes("standard")
                      ? "standard"
                      : "custom";

                    return (
                      <tr
                        key={tpl.id}
                        className={styles.directoryRow}
                        data-tplid={tpl.id}
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) {
                            return;
                          }
                          onOpenStudio(tpl);
                        }}
                      >
                        <td>
                          <div className={styles.nameCell}>
                            <span className={styles.nameTitle}>{tpl.name}</span>
                            {tpl.isDefault ? <Badge variant="success">Default</Badge> : null}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`${styles.typeText} ${
                              resolvedType === "standard" ? styles.typeStandard : styles.typeCustom
                            }`}
                          >
                            {resolvedType.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          <span className={styles.monoText}>{tpl.code}</span>
                        </td>
                        <td>
                          <span className={styles.monoText}>
                            {tpl.currency || "USD"} ({tpl.currencySymbol || "$"})
                          </span>
                        </td>
                        <td className={styles.descCell} title={tpl.description || "—"}>
                          {tpl.description || "—"}
                        </td>
                        <td className={styles.updatedCell}>{tpl.updatedAt || "—"}</td>
                        <td>
                          <div className={styles.actionsCell}>
                            {statusFilter === "archived" ? (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  iconOnly
                                  title="Restore Template"
                                  aria-label={`Restore ${tpl.name}`}
                                  onClick={() => handleRestore(tpl)}
                                >
                                  <QrewIcon name="refresh" size={14} />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger-soft"
                                  iconOnly
                                  title="Delete Permanently"
                                  aria-label={`Delete ${tpl.name}`}
                                  onClick={() => handleDelete(tpl)}
                                >
                                  <QrewIcon name="trash" size={14} />
                                </Button>
                              </>
                            ) : (
                              <>
                                {!tpl.isDefault ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    iconOnly
                                    title="Set as Default Template"
                                    aria-label={`Set ${tpl.name} as default`}
                                    onClick={() => handleSetDefault(tpl)}
                                  >
                                    <QrewIcon name="check" size={14} />
                                  </Button>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="outline"
                                  iconOnly
                                  title="Open Template Studio"
                                  aria-label={`Open Studio for ${tpl.name}`}
                                  onClick={() => onOpenStudio(tpl)}
                                >
                                  <QrewIcon name="edit" size={14} />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  iconOnly
                                  title="Duplicate Template"
                                  aria-label={`Duplicate ${tpl.name}`}
                                  onClick={() => handleDuplicate(tpl)}
                                >
                                  <QrewIcon name="layers" size={14} />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  iconOnly
                                  title="Archive Template"
                                  aria-label={`Archive ${tpl.name}`}
                                  onClick={() => handleArchive(tpl)}
                                >
                                  <QrewIcon name="archive" size={14} />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
