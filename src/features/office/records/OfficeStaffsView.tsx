"use client";

import React, { useState } from "react";
import { useOfficeSettings, useOfficeStaffs, useUpdateOfficeStaff } from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type { OfficeStaffDto, WalletStaffStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";

export function OfficeStaffsView({ officeId }: { officeId: string }) {
  const [statusFilter, setStatusFilter] = useState<"all" | WalletStaffStatus>("all");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingStaffId, setPendingStaffId] = useState<string | null>(null);

  const settingsQuery = useOfficeSettings(officeId);
  const staffsQuery = useOfficeStaffs(officeId, {
    ...(statusFilter !== "all" ? { staffStatus: statusFilter } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const updateMutation = useUpdateOfficeStaff(officeId);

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
      header: "Staff Member",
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
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          loading={pendingStaffId === row.id}
          disabled={pendingStaffId !== null}
          onClick={() => handleToggleStatus(row)}
        >
          {row.staffStatus === "active" ? "Set On Leave" : "Set Active"}
        </Button>
      ),
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>Staffs</h1>
            {settingsQuery.data?.currency ? (
              <Badge variant="mono">{settingsQuery.data.currency}</Badge>
            ) : null}
          </div>
          <p className={styles.subtitle}>Manage office staff roles, availability, and wallet balances.</p>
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

      {staffsQuery.isError ? (
        <OfficeQueryErrorAlert error={staffsQuery.error} onRetry={() => staffsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office staffs"
          enableToolbar
          searchQuery={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by name, email, or code..."
          searchAriaLabel="Search staffs"
          columns={columns}
          rows={staffsQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={staffsQuery.isPending}
          emptyTitle="No staff members"
          emptyDescription="Assign staff members to this office to manage roles and wallets."
        />
      )}
    </div>
  );
}
