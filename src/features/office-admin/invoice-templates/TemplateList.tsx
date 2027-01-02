"use client";

import React, { useState } from "react";
import {
  isApiError,
  useArchiveInvoiceTemplate,
  useInvoiceTemplates,
  useRestoreInvoiceTemplate,
  useUpdateInvoiceTemplate,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  PageHeader,
  QrewIcon,
  Stack,
  type DataTableColumn,
  type DropdownMenuEntry,
} from "@/components/ui";
import type { InvoiceTemplateListItemDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { TemplateFormModal, type TemplateFormMode } from "./TemplateFormModal";
import { UnpublishedChanges } from "./UnpublishedChanges";
import { KIND_LABELS } from "./template-helpers";
import type { TemplatePermissions } from "./useTemplatePermissions";
import styles from "./InvoiceTemplates.module.css";

interface TemplateListProps {
  tenantId: string;
  officeId: string;
  permissions: TemplatePermissions;
  onOpen: (templateId: string) => void;
}

export function TemplateList({ tenantId, officeId, permissions, onOpen }: TemplateListProps) {
  const { showToast } = useUiFeedback();
  const t = useTerms();
  const query = useInvoiceTemplates(tenantId, officeId);
  const update = useUpdateInvoiceTemplate(tenantId, officeId);
  const archive = useArchiveInvoiceTemplate(tenantId, officeId);
  const restore = useRestoreInvoiceTemplate(tenantId, officeId);
  const [form, setForm] = useState<TemplateFormMode | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<InvoiceTemplateListItemDto | null>(null);

  const forbidden = isApiError(query.error) && query.error.isForbidden;

  async function run(action: Promise<unknown>, done: string) {
    try {
      await action;
      showToast(done, "success");
    } catch (error) {
      showToast(isApiError(error) ? error.message : "Something went wrong", "danger");
    }
  }

  function actions(row: InvoiceTemplateListItemDto): DropdownMenuEntry[] {
    const active = row.status === "active";
    const list: DropdownMenuEntry[] = [
      { id: "open", label: "Open", onSelect: () => onOpen(row.id) },
    ];
    if (permissions.layout && active) {
      list.push({
        id: "rename",
        label: "Edit details",
        onSelect: () => setForm({ kind: "rename", template: row }),
      });
    }
    if (permissions.create) {
      list.push({
        id: "duplicate",
        label: "Duplicate",
        onSelect: () => setForm({ kind: "duplicate", template: row }),
      });
    }
    if (permissions.layout && active && !row.isDefault) {
      list.push({
        id: "default",
        label: row.latestVersionNo === 0 ? "Set default (publish first)" : "Set default",
        disabled: row.latestVersionNo === 0,
        onSelect: () =>
          void run(
            update.mutateAsync({ templateId: row.id, body: { isDefault: true } }),
            `"${row.name}" is now the default`,
          ),
      });
    }
    if (permissions.archive) {
      list.push(
        active
          ? { id: "archive", label: "Archive", danger: true, onSelect: () => setArchiveTarget(row) }
          : {
              id: "restore",
              label: "Restore",
              onSelect: () => void run(restore.mutateAsync(row.id), `Restored "${row.name}"`),
            },
      );
    }
    return list;
  }

  const columns: DataTableColumn<InvoiceTemplateListItemDto>[] = [
    {
      key: "name",
      header: "Name",
      sortable: true,
      searchable: true,
      sortValue: (row) => row.name,
      filterValue: (row) => row.name,
      render: (row) => (
        <div className={styles.nameCell}>
          <Button variant="ghost" size="sm" onClick={() => onOpen(row.id)}>
            {row.name}
          </Button>
          {row.isDefault ? <Badge variant="accent">Default</Badge> : null}
        </div>
      ),
    },
    {
      key: "code",
      header: "Code",
      sortable: true,
      searchable: true,
      sortValue: (row) => row.code,
      filterValue: (row) => row.code,
      render: (row) => <Badge variant="mono">{row.code}</Badge>,
    },
    {
      key: "kind",
      header: "Kind",
      sortable: true,
      sortValue: (row) => row.kind,
      cellFilter: (row) => ({ value: row.kind, label: KIND_LABELS[row.kind] }),
      render: (row) => <Badge variant="neutral">{KIND_LABELS[row.kind]}</Badge>,
    },
    {
      key: "currency",
      header: "Currency",
      sortable: true,
      sortValue: (row) => row.currency,
      cellFilter: (row) => ({ value: row.currency, label: row.currency }),
      render: (row) => <Badge variant="mono">{row.currency}</Badge>,
    },
    {
      key: "version",
      header: "Published version",
      render: (row) => (row.latestVersionNo > 0 ? `v${row.latestVersionNo}` : "Not published"),
    },
    {
      key: "changes",
      header: "Draft",
      render: (row) => (
        <UnpublishedChanges tenantId={tenantId} officeId={officeId} template={row} />
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (row) => row.status,
      cellFilter: (row) => ({
        value: row.status,
        label: row.status === "active" ? "Active" : "Archived",
      }),
      render: (row) => (
        <Badge variant={row.status === "active" ? "success" : "neutral"}>
          {row.status === "active" ? "Active" : "Archived"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <DropdownMenu
          align="right"
          trigger={
            <Button size="sm" variant="ghost" iconOnly aria-label={`Actions for ${row.name}`}>
              <QrewIcon name="chevronDown" size={14} />
            </Button>
          }
          items={actions(row)}
        />
      ),
    },
  ];

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Invoice Templates"
        description="Build invoice templates, publish versions and set their numbering."
        actions={
          permissions.create ? (
            <Button variant="primary" size="sm" onClick={() => setForm({ kind: "create" })}>
              New template
            </Button>
          ) : undefined
        }
      />

      {query.error ? (
        <Alert
          variant={forbidden ? "warning" : "danger"}
          title={forbidden ? "Access denied" : "Unable to load invoice templates"}
          description={query.error.message}
          action={
            forbidden ? undefined : (
              <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
                Retry
              </Button>
            )
          }
        />
      ) : (
        <DataTable
          ariaLabel="Invoice templates"
          enableToolbar
          searchPlaceholder="Search templates..."
          columns={columns}
          rows={query.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={query.isPending}
          emptyTitle="No invoice templates"
          emptyDescription="Create a template to start issuing invoices."
        />
      )}

      {form ? (
        <TemplateFormModal
          tenantId={tenantId}
          officeId={officeId}
          mode={form}
          onClose={() => setForm(null)}
          onCreated={onOpen}
        />
      ) : null}

      <ConfirmDialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => {
          const target = archiveTarget;
          setArchiveTarget(null);
          if (target) void run(archive.mutateAsync(target.id), `Archived "${target.name}"`);
        }}
        title="Archive template"
        description={
          archiveTarget
            ? `Archive "${archiveTarget.name}"? New invoices cannot use it${
                archiveTarget.isDefault ? `, and this ${t.office} will have no default template` : ""
              }. Existing invoices keep their version.`
            : ""
        }
        confirmLabel="Archive"
        variant="danger"
      />
    </Stack>
  );
}
