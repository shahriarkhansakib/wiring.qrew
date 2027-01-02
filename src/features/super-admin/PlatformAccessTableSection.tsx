"use client";

import React, { useMemo } from "react";
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  EmptyState,
  Section,
  Select,
  type DataTableColumn,
} from "@/components/ui";
import { RoleBadge, StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import { PLATFORM_ROLE_NAMES, type PlatformRoleSummaryDto, type PlatformUserDto } from "@/contracts";
import { filterPlatformUsers, formatPlatformUserDate } from "./platform-access-helpers";
import styles from "./SuperAdminPlatformAccessView.module.css";

interface PlatformAccessTableSectionProps {
  users: readonly PlatformUserDto[];
  roles: readonly PlatformRoleSummaryDto[];
  searchQuery: string;
  roleFilter: string;
  onSearchChange: (value: string) => void;
  onRoleFilterChange: (value: string) => void;
  onOpenCreate: () => void;
  onOpenEdit: (user: PlatformUserDto) => void;
  onToggleStatus: (user: PlatformUserDto) => void;
  onDelete: (user: PlatformUserDto) => void;
}

export function PlatformAccessTableSection({
  users,
  roles,
  searchQuery,
  roleFilter,
  onSearchChange,
  onRoleFilterChange,
  onOpenCreate,
  onOpenEdit,
  onToggleStatus,
  onDelete,
}: PlatformAccessTableSectionProps) {
  const roleFilterOptions = useMemo(() => {
    const names = roles.length > 0 ? roles.map((r) => r.name) : [...PLATFORM_ROLE_NAMES];
    return [
      { value: "", label: "All Roles" },
      ...names.map((name) => ({ value: name, label: name })),
    ];
  }, [roles]);

  const filteredUsers = useMemo(
    () => filterPlatformUsers(users, searchQuery, roleFilter),
    [users, searchQuery, roleFilter]
  );

  const columns = useMemo<DataTableColumn<PlatformUserDto>[]>(
    () => [
      {
        key: "name",
        header: "Name",
        sortable: true,
        sortValue: (row) => row.name,
        filterValue: (row) => row.name,
        render: (row, ctx) => (
          <div className={styles.userCell}>
            <Avatar name={row.name} size="sm" />
            <span className={styles.userName}>{ctx.highlight(row.name)}</span>
          </div>
        ),
      },
      {
        key: "email",
        header: "Email",
        sortable: true,
        sortValue: (row) => row.email,
        filterValue: (row) => row.email,
        render: (row, ctx) => <span className={styles.mutedText}>{ctx.highlight(row.email)}</span>,
      },
      {
        key: "platformRole",
        header: "Assigned Role",
        sortable: true,
        sortValue: (row) => row.platformRole,
        filterValue: (row) => row.platformRole,
        cellFilter: (row) => ({ value: row.platformRole, label: row.platformRole }),
        render: (row) => <RoleBadge roleName={row.platformRole} level="platform" />,
      },
      {
        key: "mfaEnrolled",
        header: "MFA",
        filterValue: (row) => (row.mfaEnrolled ? "Enrolled" : "Pending"),
        render: (row) => (
          <Badge variant={row.mfaEnrolled ? "success" : "warning"} dot>
            {row.mfaEnrolled ? "Enrolled" : "Pending"}
          </Badge>
        ),
      },
      {
        key: "status",
        header: "Account Status",
        sortable: true,
        sortValue: (row) => row.status,
        filterValue: (row) => row.status,
        cellFilter: (row) => ({ value: row.status, label: row.status }),
        render: (row) => (
          <StatusBadge status={row.status === "active" ? "Active" : "Suspended"} />
        ),
      },
      {
        key: "createdAt",
        header: "Joined",
        sortable: true,
        sortType: "date",
        sortValue: (row) => row.createdAt,
        filterValue: (row) => formatPlatformUserDate(row.createdAt),
        render: (row) => (
          <span className={styles.mutedText}>{formatPlatformUserDate(row.createdAt)}</span>
        ),
      },
      {
        key: "actions",
        header: "Actions",
        searchable: false,
        render: (row) => (
          <div className={styles.actionsCell}>
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Edit role for ${row.name}`}
              title="Edit roles"
              onClick={() => onOpenEdit(row)}
            >
              <QrewIcon name="edit" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              aria-label={
                row.status === "active" ? `Suspend ${row.name}` : `Activate ${row.name}`
              }
              title={row.status === "active" ? "Suspend account" : "Activate account"}
              onClick={() => onToggleStatus(row)}
            >
              <QrewIcon name={row.status === "active" ? "pause" : "play"} />
            </Button>
            <Button
              variant="danger-soft"
              size="sm"
              aria-label={`Remove ${row.name}`}
              title="Remove administrator"
              onClick={() => onDelete(row)}
            >
              <QrewIcon name="trash" />
            </Button>
          </div>
        ),
      },
    ],
    [onDelete, onOpenEdit, onToggleStatus]
  );

  return (
    <Section
      title="Administrator Accounts"
      description="Direct-creation only — no invitations"
      variant="surface"
    >
      {users.length === 0 ? (
        <EmptyState
          icon={<QrewIcon name="users" />}
          title="No platform administrators found"
          description="Create an administrator account directly to grant platform access."
          action={
            <Button variant="primary" size="sm" onClick={onOpenCreate}>
              <QrewIcon name="plus" />
              <span>Create Administrator</span>
            </Button>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          rows={filteredUsers}
          rowKey={(row) => row.id}
          enableToolbar
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          searchPlaceholder="Search by name or email…"
          searchAriaLabel="Search platform administrators"
          onResetFilters={() => {
            onSearchChange("");
            onRoleFilterChange("");
          }}
          toolbarActions={
            <div className={styles.roleFilterWrap}>
              <Select
                size="sm"
                aria-label="Filter by platform role"
                options={roleFilterOptions}
                value={roleFilter}
                onChange={(e) => onRoleFilterChange(e.target.value)}
              />
              {roleFilter ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onRoleFilterChange("")}
                >
                  Clear
                </Button>
              ) : null}
            </div>
          }
          emptyTitle={
            searchQuery || roleFilter ? "No matching administrators" : "No administrator accounts"
          }
          emptyDescription={
            searchQuery || roleFilter
              ? "Try clearing or changing your search query or role filter."
              : "Create an administrator account directly to grant platform access."
          }
          ariaLabel="Platform administrator accounts"
        />
      )}
    </Section>
  );
}
