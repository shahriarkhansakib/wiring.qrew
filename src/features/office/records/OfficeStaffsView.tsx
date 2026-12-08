"use client";

import React, { useState } from "react";
import { useOfficeSettings, useOfficeStaffs, useUpdateOfficeStaff } from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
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

  const settingsQuery = useOfficeSettings(officeId);
  const staffsQuery = useOfficeStaffs(officeId, {
    ...(statusFilter !== "all" ? { staffStatus: statusFilter } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const updateMutation = useUpdateOfficeStaff(officeId);

  const handleToggleStatus = async (staff: OfficeStaffDto) => {
    setActionError(null);
    try {
      await updateMutation.mutateAsync({
        staffId: staff.id,
        body: { staffStatus: staff.staffStatus === "active" ? "on_leave" : "active" },
      });
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Unable to update staff status.");
    }
  };

  const columns: DataTableColumn<OfficeStaffDto>[] = [
    {
      key: "staffCode",
      header: "Code",
      render: (row) => <span className={styles.mono}>{row.staffCode}</span>,
    },
    {
      key: "name",
      header: "Staff Member",
      render: (row) => (
        <div>
          <div>{row.name}</div>
          <div className={styles.muted}>{row.email}</div>
        </div>
      ),
    },
    {
      key: "officeRole",
      header: "Role",
      render: (row) => row.officeRole,
    },
    {
      key: "staffStatus",
      header: "Status",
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
      render: (row) => (
        <span
          className={
            row.walletBalanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount
          }
        >
          {formatMoney(row.walletBalanceMinor, row.currency)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) => (
        <Button
          size="sm"
          variant="secondary"
          loading={updateMutation.isPending}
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
        <div className={styles.searchWrap}>
          <Input
            aria-label="Search staffs"
            placeholder="Search by name, email, or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {actionError ? <Alert variant="danger" title="Update failed" description={actionError} /> : null}

      {staffsQuery.isError ? (
        <OfficeQueryErrorAlert error={staffsQuery.error} onRetry={() => staffsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office staffs"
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
