"use client";

import React, { useMemo, useState } from "react";
import {
  useCommerceOfficeSettings,
  useOfficeConfig,
  useOfficeSettings,
  useOfficeStaffs,
  useUpdateOfficeStaff,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Modal,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type {
  OfficeConfiguredFields,
  OfficeConfiguredFieldValue,
  OfficeStaffDto,
  WalletStaffStatus,
} from "@/contracts";
import { formatMoney } from "@/lib/money";
import {
  ConfiguredFieldsInputs,
  OfficeQueryErrorAlert,
  buildConfiguredFieldColumns,
  extractApiErrors,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { useTerms } from "@/lib/terms";

export function OfficeStaffsView({
  officeId,
  tenantId,
}: {
  officeId: string;
  tenantId?: string;
}) {
  const terms = useTerms();
  const [statusFilter, setStatusFilter] = useState<"all" | WalletStaffStatus>("all");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingStaffId, setPendingStaffId] = useState<string | null>(null);
  const [editingStaff, setEditingStaff] = useState<OfficeStaffDto | null>(null);
  const [fields, setFields] = useState<OfficeConfiguredFields>({});

  const configQuery = useOfficeConfig(officeId);
  const commerceSettingsQuery = useCommerceOfficeSettings(tenantId ?? "", tenantId ? officeId : "");
  const legacySettingsQuery = useOfficeSettings(tenantId ? "" : officeId);
  const settingsQuery = tenantId ? commerceSettingsQuery : legacySettingsQuery;
  const staffsQuery = useOfficeStaffs(officeId, {
    ...(statusFilter !== "all" ? { staffStatus: statusFilter } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const updateMutation = useUpdateOfficeStaff(officeId);

  const dynamicFieldConfigs = useMemo(
    () => (configQuery.data?.pages.staffs ?? []).filter((f) => !f.isSystem),
    [configQuery.data]
  );
  const hasFormFields = dynamicFieldConfigs.some((f) => f.showInForm);

  const handleToggleStatus = async (staff: OfficeStaffDto) => {
    setActionError(null);
    setPendingStaffId(staff.id);
    try {
      await updateMutation.mutateAsync({
        staffId: staff.id,
        body: { staffStatus: staff.staffStatus === "active" ? "on_leave" : "active" },
      });
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Unable to update staff status.");
    } finally {
      setPendingStaffId(null);
    }
  };

  const handleFieldChange = (key: string, value: OfficeConfiguredFieldValue) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    try {
      await updateMutation.mutateAsync({
        staffId: editingStaff.id,
        body: { fields },
      });
      setEditingStaff(null);
    } catch {
      // surfaced via updateMutation.error
    }
  };

  const columns: DataTableColumn<OfficeStaffDto>[] = [
    {
      key: "staffCode",
      header: "Code",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.staffCode,
      sortValue: (row) => row.staffCode,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.staffCode)}</span>,
    },
    {
      key: "name",
      header: terms.Member,
      sortable: true,
      filterable: true,
      filterValue: (row) => `${row.name} ${row.email}`,
      sortValue: (row) => row.name,
      render: (row, ctx) => (
        <div>
          <div>{ctx.highlight(row.name)}</div>
          <div className={styles.muted}>{ctx.highlight(row.email)}</div>
        </div>
      ),
    },
    {
      key: "officeRole",
      header: "Role",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.officeRole,
      sortValue: (row) => row.officeRole,
      render: (row, ctx) => ctx.highlight(row.officeRole),
    },
    {
      key: "staffStatus",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.staffStatus,
      sortValue: (row) => row.staffStatus,
      render: (row) => (
        <Badge variant={row.staffStatus === "active" ? "success" : "warning"}>
          {row.staffStatus === "active" ? "Active" : "On Leave"}
        </Badge>
      ),
    },
    {
      key: "walletBalanceMinor",
      header: "Wallet Balance",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.walletBalanceMinor, row.currency),
      sortValue: (row) => row.walletBalanceMinor,
      render: (row, ctx) => (
        <span
          className={
            row.walletBalanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount
          }
        >
          {ctx.highlight(formatMoney(row.walletBalanceMinor, row.currency))}
        </span>
      ),
    },
    ...buildConfiguredFieldColumns<OfficeStaffDto>(dynamicFieldConfigs, (row) => row.fields),
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          {hasFormFields ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={pendingStaffId !== null}
              onClick={() => {
                setEditingStaff(row);
                setFields(row.fields);
              }}
            >
              Edit Fields
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            loading={pendingStaffId === row.id}
            disabled={pendingStaffId !== null}
            onClick={() => handleToggleStatus(row)}
          >
            {row.staffStatus === "active" ? "Set On Leave" : "Set Active"}
          </Button>
        </div>
      ),
    },
  ];

  const { fieldErrors, formError } = extractApiErrors(updateMutation.error);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>{terms.Members}</h1>
            {settingsQuery.data?.currency ? (
              <Badge variant="mono">{settingsQuery.data.currency}</Badge>
            ) : null}
          </div>
          <p className={styles.subtitle}>Roles, availability and wallet balances in this {terms.office}.</p>
        </div>
      </div>

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={statusFilter}
          onChange={(v) => setStatusFilter(v as "all" | WalletStaffStatus)}
          options={[
            { id: "all", label: "All" },
            { id: "active", label: "Active" },
            { id: "on_leave", label: "On Leave" },
          ]}
        />
      </div>

      {actionError ? <Alert variant="danger" title="Update failed" description={actionError} /> : null}

      {configQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} field configuration`}
          error={configQuery.error}
          onRetry={() => configQuery.refetch()}
        />
      ) : settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : staffsQuery.isError ? (
        <OfficeQueryErrorAlert error={staffsQuery.error} onRetry={() => staffsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel={`${terms.Office} ${terms.members}`}
          enableToolbar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by name, email, or code..."
          searchAriaLabel={`Search ${terms.members}`}
          columns={columns}
          rows={staffsQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={staffsQuery.isPending || configQuery.isPending || settingsQuery.isPending}
          emptyTitle={`No ${terms.members}`}
          emptyDescription={`Assign ${terms.members} to this ${terms.office} to manage roles and wallets.`}
        />
      )}

      {editingStaff ? (
        <Modal
          open={Boolean(editingStaff)}
          onClose={() => setEditingStaff(null)}
          title={`Edit ${editingStaff.name}`}
          footer={
            <div className={styles.modalFooter}>
              <Button variant="secondary" onClick={() => setEditingStaff(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                form="office-staff-fields-form"
                variant="primary"
                loading={updateMutation.isPending}
              >
                Save Changes
              </Button>
            </div>
          }
        >
          <form id="office-staff-fields-form" className={styles.formGrid} onSubmit={handleSaveFields}>
            {formError ? <Alert variant="danger" title="Save failed" description={formError} /> : null}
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
