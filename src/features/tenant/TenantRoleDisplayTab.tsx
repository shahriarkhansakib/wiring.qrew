"use client";

import React from "react";
import { Button, Input, QrewIcon, Select, Stack } from "@/components/ui";
import type { PermissionCatalogItemDto, TenantRoleOfficeSummaryDto } from "@/contracts";
import {
  isEligiblePermission,
  ROLE_COLORS,
  slugifyRoleKey,
  type EditorTab,
  type RoleDraft,
  type RoleScope,
} from "./role-studio-utils";
import styles from "./TenantRolesView.module.css";

interface TenantRoleDisplayTabProps {
  readonly isCreating: boolean;
  readonly isReadOnly: boolean;
  readonly keyTouched: boolean;
  readonly effectiveDraft: RoleDraft;
  readonly offices: readonly TenantRoleOfficeSummaryDto[];
  readonly catalogItems: readonly PermissionCatalogItemDto[];
  readonly fieldErrors: { readonly name?: string; readonly key?: string; readonly officeId?: string };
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
  return (
    <Stack direction="vertical" gap="4">
      <Input
        id="custom-role-name"
        label="Role name"
        type="text"
        required
        minLength={2}
        maxLength={80}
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

      <Input
        id="custom-role-key"
        label="Role key"
        type="text"
        required
        minLength={2}
        maxLength={63}
        disabled={!isCreating}
        value={effectiveDraft.key}
        error={fieldErrors.key}
        hint={
          isCreating
            ? "Lowercase letters, numbers, hyphens or underscores. Cannot be changed later."
            : "Role keys are permanent identifiers."
        }
        onChange={(e) => {
          onKeyTouched();
          onDraftChange((prev) => ({ ...prev, key: e.target.value }));
        }}
        placeholder="ops-lead"
      />

      <div>
        <div className={styles.colorHead}>
          <span className={styles.fieldLabel}>Role color</span>
          <code className={styles.colorCode}>{effectiveDraft.color}</code>
        </div>
        <div className={styles.swatches}>
          {ROLE_COLORS.map((hex) => {
            const selected = effectiveDraft.color.toLowerCase() === hex.toLowerCase();
            return (
              <Button
                key={hex}
                type="button"
                size="sm"
                variant="ghost"
                disabled={isReadOnly}
                aria-label={`Select role color ${hex}`}
                aria-pressed={selected}
                data-testid={`role-color-swatch-${hex.slice(1)}`}
                onClick={() => onDraftChange((prev) => ({ ...prev, color: hex }))}
                style={{ "--local-role-color": hex }}
                className={`${styles.swatch}${selected ? ` ${styles.swatchSelected}` : ""}`}
              >
                {selected ? <QrewIcon name="check" size={14} /> : null}
              </Button>
            );
          })}

          <label
            className={`${styles.colorCustom}${isReadOnly ? ` ${styles.colorCustomDisabled}` : ""}`}
          >
            <span className={styles.colorInputWrap}>
              <Input
                type="color"
                size="sm"
                aria-label="Custom role color"
                data-testid="role-color-picker"
                disabled={isReadOnly}
                value={effectiveDraft.color}
                onChange={(e) => onDraftChange((prev) => ({ ...prev, color: e.target.value }))}
              />
            </span>
            <span>Custom</span>
          </label>
        </div>
      </div>

      <div className={styles.scopeGrid}>
        <Select
          id="custom-role-scope"
          label="Role scope"
          value={effectiveDraft.scopeType}
          disabled={!isCreating}
          options={[
            { value: "tenant", label: "Tenant-wide" },
            { value: "office", label: "Office-scoped" },
          ]}
          onChange={(e) => {
            const scopeType = e.target.value as RoleScope;
            onDraftChange((prev) => ({
              ...prev,
              scopeType,
              officeId: "",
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
            label="Specific office (optional)"
            value={effectiveDraft.officeId}
            disabled={!isCreating}
            error={fieldErrors.officeId}
            options={[
              { value: "", label: "All offices in tenant" },
              ...offices.map((o) => ({ value: o.id, label: o.name })),
            ]}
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
