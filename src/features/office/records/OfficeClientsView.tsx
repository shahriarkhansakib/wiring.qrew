"use client";

import React, { useMemo, useState } from "react";
import {
  useArchiveOfficeClient,
  useCreateOfficeClient,
  useOfficeClients,
  useUpdateOfficeClient,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  Modal,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type {
  OfficeClientDto,
  OfficeConfiguredFields,
  OfficeConfiguredFieldValue,
  OfficeRecordLifecycleStatus,
} from "@/contracts";
import { createDefaultOfficeWorkspaceConfig } from "@/lib/office-sections-config";
import {
  ConfiguredFieldsInputs,
  OfficeQueryErrorAlert,
  extractApiErrors,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";

function clientDetailsSummary(fields: OfficeConfiguredFields): string {
  return Object.entries(fields)
    .filter(([, val]) => val !== null && val !== "")
    .slice(0, 2)
    .map(([, val]) => String(val))
    .join(" · ");
}

export function OfficeClientsView({ officeId }: { officeId: string }) {
  const [lifecycleStatus, setLifecycleStatus] = useState<OfficeRecordLifecycleStatus>("active");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OfficeClientDto | null>(null);
  const [name, setName] = useState("");
  const [fields, setFields] = useState<OfficeConfiguredFields>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingClientId, setPendingClientId] = useState<string | null>(null);

  const clientsQuery = useOfficeClients(officeId, {
    lifecycleStatus,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const createMutation = useCreateOfficeClient(officeId);
  const updateMutation = useUpdateOfficeClient(officeId);
  const archiveMutation = useArchiveOfficeClient(officeId);

  const dynamicFieldConfigs = useMemo(
    () =>
      createDefaultOfficeWorkspaceConfig(officeId).pages.customers.fields.filter(
        (f) => f.key !== "name"
      ),
    [officeId]
  );

  const openCreate = () => {
    setEditing(null);
    setName("");
    setFields({});
    setModalOpen(true);
  };

  const openEdit = (client: OfficeClientDto) => {
    setEditing(client);
    setName(client.name);
    setFields(client.fields);
    setModalOpen(true);
  };

  const handleFieldChange = (key: string, value: OfficeConfiguredFieldValue) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await updateMutation.mutateAsync({
        clientId: editing.id,
        body: { name: name.trim(), fields },
      });
    } else {
      await createMutation.mutateAsync({ name: name.trim(), fields });
    }
    setModalOpen(false);
  };

  const handleArchive = async (client: OfficeClientDto) => {
    setActionError(null);
    setPendingClientId(client.id);
    try {
      await archiveMutation.mutateAsync({
        clientId: client.id,
        body: { archived: client.lifecycleStatus !== "archived" },
      });
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Unable to update archive status.");
    } finally {
      setPendingClientId(null);
    }
  };

  const columns: DataTableColumn<OfficeClientDto>[] = [
    {
      key: "code",
      header: "Code",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.code,
      sortValue: (row) => row.code,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.code)}</span>,
    },
    {
      key: "name",
      header: "Client Name",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.name,
      sortValue: (row) => row.name,
      render: (row, ctx) => ctx.highlight(row.name),
    },
    {
      key: "fields",
      header: "Details",
      sortable: true,
      filterable: true,
      filterValue: (row) => clientDetailsSummary(row.fields),
      sortValue: (row) => clientDetailsSummary(row.fields),
      render: (row, ctx) => {
        const summary = clientDetailsSummary(row.fields);
        return <span className={styles.muted}>{summary ? ctx.highlight(summary) : "—"}</span>;
      },
    },
    {
      key: "lifecycleStatus",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.lifecycleStatus,
      sortValue: (row) => row.lifecycleStatus,
      render: (row) => (
        <Badge variant={row.lifecycleStatus === "active" ? "success" : "neutral"}>
          {row.lifecycleStatus}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          {row.lifecycleStatus === "active" ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={pendingClientId !== null}
              onClick={() => openEdit(row)}
            >
              Edit
            </Button>
          ) : null}
          <Button
            size="sm"
            variant={row.lifecycleStatus === "archived" ? "secondary" : "danger-soft"}
            loading={pendingClientId === row.id}
            disabled={pendingClientId !== null}
            onClick={() => handleArchive(row)}
          >
            {row.lifecycleStatus === "archived" ? "Unarchive" : "Archive"}
          </Button>
        </div>
      ),
    },
  ];

  const activeMutation = editing ? updateMutation : createMutation;
  const { fieldErrors, formError } = extractApiErrors(activeMutation.error);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Clients</h1>
          <p className={styles.subtitle}>Manage office clients and soft-archive inactive records.</p>
        </div>
        <Button variant="primary" onClick={openCreate}>
          New Client
        </Button>
      </div>

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={lifecycleStatus}
          onChange={(v) => setLifecycleStatus(v as OfficeRecordLifecycleStatus)}
          options={[
            { id: "active", label: "Active" },
            { id: "archived", label: "Archived" },
          ]}
        />
      </div>

      {actionError ? <Alert variant="danger" title="Action failed" description={actionError} /> : null}

      {clientsQuery.isError ? (
        <OfficeQueryErrorAlert error={clientsQuery.error} onRetry={() => clientsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office clients"
          enableToolbar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search clients..."
          searchAriaLabel="Search clients"
          columns={columns}
          rows={clientsQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={clientsQuery.isPending}
          emptyTitle={`No ${lifecycleStatus} clients`}
          emptyDescription="Create a client to link it to office files."
        />
      )}

      {modalOpen ? (
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editing ? `Edit Client ${editing.code}` : "New Client"}
          footer={
            <div className={styles.modalFooter}>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="office-client-form"
                variant="primary"
                loading={activeMutation.isPending}
              >
                {editing ? "Save Changes" : "Create Client"}
              </Button>
            </div>
          }
        >
          <form id="office-client-form" className={styles.formGrid} onSubmit={handleSubmit}>
            {formError ? <Alert variant="danger" title="Save failed" description={formError} /> : null}
            <Input
              label="Client Name"
              required
              value={name}
              error={fieldErrors.name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Apex Shipping Lines Ltd."
            />
            <ConfiguredFieldsInputs
              fieldConfigs={dynamicFieldConfigs}
              values={fields}
              onChange={handleFieldChange}
              fieldErrors={fieldErrors}
            />
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
