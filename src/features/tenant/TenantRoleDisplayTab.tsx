"use client";

import React from "react";
import { Button, Input, QrewIcon, Select, Stack } from "@/components/ui";
import type { OfficeDto, PermissionCatalogItemDto } from "@/contracts";
import {
  isEligiblePermission,
  slugifyRoleKey,
  type EditorTab,
  type RoleDraft,
  type RoleScope,
} from "./role-studio-utils";
import styles from "./TenantRolesView.module.css";
import { useTerms } from "@/lib/terms";

interface TenantRoleDisplayTabProps {
  readonly isCreating: boolean;
  readonly isReadOnly: boolean;
  readonly keyTouched: boolean;
  readonly effectiveDraft: RoleDraft;
  readonly offices: readonly OfficeDto[];
  readonly catalogItems: readonly PermissionCatalogItemDto[];
  readonly fieldErrors: {
    readonly name?: string;
    readonly key?: string;
    readonly officeId?: string;
  };
  readonly onDraftChange: (updater: (prev: RoleDraft) => RoleDraft) => void;
  readonly onKeyTouched: () => void;
  readonly onActiveTabChange: (tab: EditorTab) => void;
}

export function TenantRoleDisplayTab({
  isCreating,
  isReadOnly,
  keyTouched,
  effectiveDraft,
  offices,
  catalogItems,
  fieldErrors,
  onDraftChange,
  onKeyTouched,
  onActiveTabChange,
}: TenantRoleDisplayTabProps) {
  const terms = useTerms();
  // The key is made from the name. People see it only when that fails: a name without Latin
  // letters or digits (Bangla, for example), or a key the server refuses.
  const needsKey =
    isCreating &&
    (keyTouched ||
      Boolean(fieldErrors.key) ||
      (effectiveDraft.name.trim() !== "" && !slugifyRoleKey(effectiveDraft.name)));
  return (
    <Stack direction="vertical" gap="4">
      <Input
        id="custom-role-name"
        label="Role name"
        type="text"
        required
        minLength={2}
        maxLength={100}
        disabled={isReadOnly}
        value={effectiveDraft.name}
        error={fieldErrors.name}
        onChange={(e) => {
          const name = e.target.value;
          onDraftChange((prev) => ({
            ...prev,
            name,
            key: isCreating && !keyTouched ? slugifyRoleKey(name) : prev.key,
          }));
        }}
        placeholder="Operations Lead"
      />

      {needsKey ? (
        <Input
          id="custom-role-key"
          label="Short name in English letters"
          type="text"
          required
          minLength={2}
          maxLength={63}
          value={effectiveDraft.key}
          error={fieldErrors.key}
          hint="Lowercase letters, numbers, hyphens or underscores. Cannot be changed later."
          onChange={(e) => {
            onKeyTouched();
            onDraftChange((prev) => ({ ...prev, key: e.target.value }));
          }}
          placeholder="ops-lead"
        />
      ) : null}

      <div className={styles.scopeGrid}>
        <Select
          id="custom-role-scope"
          label="Role scope"
          value={effectiveDraft.scopeType}
          disabled={!isCreating}
          options={[
            { value: "tenant", label: `${terms.Tenant}-wide` },
            { value: "office", label: `${terms.Office}-scoped` },
          ]}
          onChange={(e) => {
            const scopeType = e.target.value as RoleScope;
            onDraftChange((prev) => ({
              ...prev,
              scopeType,
              officeId: scopeType === "office" ? (offices[0]?.id ?? "") : "",
              permissions: prev.permissions.filter((key) => {
                const perm = catalogItems.find((p) => p.key === key);
                return perm ? isEligiblePermission(perm, scopeType) : false;
              }),
            }));
          }}
        />

        {effectiveDraft.scopeType === "office" && offices.length > 0 ? (
          <Select
            id="custom-role-office"
            label={terms.Office}
            value={effectiveDraft.officeId || offices[0]?.id || ""}
            disabled={!isCreating}
            error={fieldErrors.officeId}
            options={offices.map((o) => ({ value: o.id, label: o.name }))}
            onChange={(e) => onDraftChange((prev) => ({ ...prev, officeId: e.target.value }))}
          />
        ) : null}
      </div>

      {isCreating ? (
        <div>
          <Button type="button" variant="secondary" onClick={() => onActiveTabChange("permissions")}>
            <QrewIcon name="roles" size={15} />
            <span>Next: choose permissions</span>
          </Button>
        </div>
      ) : null}
    </Stack>
  );
}
