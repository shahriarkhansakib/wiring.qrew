"use client";

import React, { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import type { RoleStudioScopeType, TenantStudioRole } from "@/lib/types";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import {
  draftFromRole,
  EMPTY_ROLE_DRAFT,
  getBundledPermissions,
  isEligible,
  mergePermissions,
  normalizePermissionsPayload,
  resolveRoleColor,
  ROLE_COLORS,
  sameSet,
  slugifyRoleKey,
  STORAGE_CUSTOM_PERMS_KEY,
  type EditorTab,
  type PermissionCatalogItem,
  type RoleDraft,
  type RoleScope,
} from "./role-studio-utils";

const customPermsListeners = new Set<() => void>();
let cachedRawCustomPerms: string | null = null;
let cachedParsedCustomPerms: PermissionCatalogItem[] = [];

function subscribeCustomPerms(listener: () => void) {
  customPermsListeners.add(listener);
  return () => {
    customPermsListeners.delete(listener);
  };
}

function getCustomPermsSnapshot(): PermissionCatalogItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_CUSTOM_PERMS_KEY);
    if (raw === cachedRawCustomPerms) return cachedParsedCustomPerms;
    cachedRawCustomPerms = raw;
    cachedParsedCustomPerms = raw ? normalizePermissionsPayload(JSON.parse(raw)) : [];
    return cachedParsedCustomPerms;
  } catch {
    return [];
  }
}

const EMPTY_PERMS: PermissionCatalogItem[] = [];
function getCustomPermsServerSnapshot(): PermissionCatalogItem[] {
  return EMPTY_PERMS;
}

function saveCustomPermsToStorage(
  basePermissions: readonly PermissionCatalogItem[],
  nextAllPermissions: readonly PermissionCatalogItem[]
) {
  if (typeof window === "undefined") return;
  try {
    const baseByKey = new Map(basePermissions.map((p) => [p.key, p]));
    const extras = nextAllPermissions.filter((p) => {
      const baseMatch = baseByKey.get(p.key);
      return !baseMatch || JSON.stringify(baseMatch) !== JSON.stringify(p);
    });
    const serialized = JSON.stringify(extras);
    window.localStorage.setItem(STORAGE_CUSTOM_PERMS_KEY, serialized);
    cachedRawCustomPerms = serialized;
    cachedParsedCustomPerms = extras;
    customPermsListeners.forEach((l) => l());
  } catch {
    // Ignore storage quota errors.
  }
}

function ScopeBadge({ value }: { readonly value: string }) {
  const normalized = value.toLowerCase();
  const variantClass =
    normalized === "tenant"
      ? "is-tenant"
      : normalized === "office"
        ? "is-office"
        : normalized === "platform"
          ? "is-platform"
          : "";
  return <span className={`role-studio-scope-badge ${variantClass}`}>{value}</span>;
}

export function TenantRolesView({ tenantId }: { tenantId: string }) {
  const { store, version, mutate } = useQrewStore();
  const { confirmDialog, showToast } = useUiFeedback();

  const tenant = store.getTenantById(tenantId);
  const basePermissions = useMemo(() => getBundledPermissions(), []);
  const extraPermissions = useSyncExternalStore(
    subscribeCustomPerms,
    getCustomPermsSnapshot,
    getCustomPermsServerSnapshot
  );

  const permissions = useMemo(
    () => mergePermissions(basePermissions, extraPermissions),
    [basePermissions, extraPermissions]
  );

  const roles = useMemo(() => {
    void version;
    return tenant ? store.getTenantStudioRoles(tenant.id) : [];
  }, [store, version, tenant]);

  const offices = useMemo(() => {
    void version;
    return tenant ? store.getOfficesByTenant(tenant.id) : [];
  }, [store, version, tenant]);

  const defaultRole = useMemo(
    () => roles.find((r) => !r.isSystem) ?? roles[0] ?? null,
    [roles]
  );

  const [roleSearch, setRoleSearch] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(defaultRole?.id ?? null);
  const [isCreating, setIsCreating] = useState(false);
  const [activeTab, setActiveTab] = useState<EditorTab>("display");
  const [draft, setDraft] = useState<RoleDraft>(
    defaultRole ? draftFromRole(defaultRole) : EMPTY_ROLE_DRAFT
  );
  const [keyTouched, setKeyTouched] = useState(false);
  const [permFilter, setPermFilter] = useState("");
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<{ type: "error" | "success"; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedRole = useMemo(() => {
    if (isCreating) return null;
    return roles.find((r) => r.id === selectedRoleId) ?? defaultRole;
  }, [isCreating, roles, selectedRoleId, defaultRole]);

  const effectiveDraft = useMemo(() => {
    if (isCreating) return draft;
    if (!selectedRole) return EMPTY_ROLE_DRAFT;
    if (selectedRoleId === selectedRole.id) return draft;
    return draftFromRole(selectedRole);
  }, [isCreating, selectedRole, selectedRoleId, draft]);

  const isReadOnly = selectedRole?.isSystem ?? false;
  const editorScope: RoleScope | RoleStudioScopeType = selectedRole
    ? selectedRole.scopeType
    : effectiveDraft.scopeType;

  const isDirty = useMemo(() => {
    if (isCreating) return true;
    if (!selectedRole || selectedRole.isSystem) return false;
    return (
      effectiveDraft.name.trim() !== selectedRole.name ||
      effectiveDraft.color.toLowerCase() !== resolveRoleColor(selectedRole).toLowerCase() ||
      !sameSet(effectiveDraft.permissions, selectedRole.permissions)
    );
  }, [isCreating, selectedRole, effectiveDraft]);

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(q) ||
        role.key.toLowerCase().includes(q) ||
        role.scopeType.toLowerCase().includes(q)
    );
  }, [roles, roleSearch]);

  const customRoles = filteredRoles.filter((r) => !r.isSystem);
  const systemRoles = filteredRoles.filter((r) => r.isSystem);

  const selectedSet = useMemo(() => new Set(effectiveDraft.permissions), [effectiveDraft.permissions]);

  const permissionGroups = useMemo(() => {
    const q = permFilter.trim().toLowerCase();
    const groups = new Map<string, PermissionCatalogItem[]>();
    for (const perm of permissions) {
      if (!isEligible(perm, editorScope)) continue;
      if (
        q &&
        !perm.key.toLowerCase().includes(q) &&
        !perm.moduleKey.toLowerCase().includes(q) &&
        !perm.description.toLowerCase().includes(q)
      ) {
        continue;
      }
      const list = groups.get(perm.moduleKey) ?? [];
      list.push(perm);
      groups.set(perm.moduleKey, list);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([moduleKey, all]) => {
        all.sort((a, b) => a.key.localeCompare(b.key));
        return {
          moduleKey,
          all,
          items: showSelectedOnly ? all.filter((p) => selectedSet.has(p.key)) : all,
        };
      })
      .filter((group) => group.items.length > 0);
  }, [permissions, editorScope, permFilter, showSelectedOnly, selectedSet]);

  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }

  function notify(type: "error" | "success", message: string) {
    setNotice({ type, message });
    showToast(message, type === "error" ? "danger" : "success");
  }

  function runWithUnsavedGuard(action: () => void) {
    if (!isDirty || isReadOnly) {
      action();
      return;
    }
    confirmDialog({
      title: "Discard unsaved changes?",
      message: "You have unsaved changes on the current role. Discard them and continue?",
      confirmText: "Discard",
      confirmClass: "btn-danger",
      onConfirm: action,
    });
  }

  function selectRole(role: TenantStudioRole) {
    if (role.id === selectedRole?.id && !isCreating) return;
    runWithUnsavedGuard(() => {
      setIsCreating(false);
      setSelectedRoleId(role.id);
      setDraft(draftFromRole(role));
      setConfirmDelete(false);
      setPermFilter("");
    });
  }

  function startCreate() {
    if (isCreating) return;
    runWithUnsavedGuard(() => {
      setIsCreating(true);
      setSelectedRoleId(null);
      setDraft(EMPTY_ROLE_DRAFT);
      setKeyTouched(false);
      setActiveTab("display");
      setConfirmDelete(false);
      setPermFilter("");
    });
  }

  function cancelCreate() {
    setIsCreating(false);
    setSelectedRoleId(defaultRole?.id ?? null);
    setDraft(defaultRole ? draftFromRole(defaultRole) : EMPTY_ROLE_DRAFT);
  }

  function resetDraft() {
    if (selectedRole) setDraft(draftFromRole(selectedRole));
  }

  function setRolePermissions(next: readonly string[]) {
    setDraft((prev) => ({
      ...(isCreating || !selectedRole || selectedRoleId === selectedRole.id
        ? prev
        : draftFromRole(selectedRole)),
      permissions: next,
    }));
  }

  function togglePermission(key: string) {
    setRolePermissions(
      effectiveDraft.permissions.includes(key)
        ? effectiveDraft.permissions.filter((item) => item !== key)
        : [...effectiveDraft.permissions, key]
    );
  }

  function setGroup(items: readonly PermissionCatalogItem[], enabled: boolean) {
    const keys = items.map((p) => p.key);
    if (enabled) {
      setRolePermissions([...new Set([...effectiveDraft.permissions, ...keys])]);
    } else {
      const remove = new Set(keys);
      setRolePermissions(effectiveDraft.permissions.filter((k) => !remove.has(k)));
    }
  }

  function toggleGroupCollapsed(moduleKey: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(moduleKey)) next.delete(moduleKey);
      else next.add(moduleKey);
      return next;
    });
  }

  function handleCreateRole() {
    if (!tenant) return;
    try {
      const created = mutate((s) =>
        s.createTenantStudioRole(tenant.id, {
          name: effectiveDraft.name,
          key: effectiveDraft.key,
          color: effectiveDraft.color,
          scopeType: effectiveDraft.scopeType,
          officeId: effectiveDraft.officeId || null,
          permissions: effectiveDraft.permissions,
        })
      );
      setSelectedRoleId(created.id);
      setDraft(draftFromRole(created));
      setIsCreating(false);
      notify("success", `Custom role "${created.name}" created.`);
    } catch (err) {
      setActiveTab("display");
      notify("error", err instanceof Error ? err.message : "Unable to create custom role.");
    }
  }

  function handleSaveEdit() {
    if (!tenant || !selectedRole) return;
    try {
      const updated = mutate((s) =>
        s.updateTenantStudioRole(tenant.id, selectedRole.id, {
          name: effectiveDraft.name,
          color: effectiveDraft.color,
          permissions: effectiveDraft.permissions,
        })
      );
      if (updated) {
        setDraft(draftFromRole(updated));
        notify("success", `Custom role "${updated.name}" updated.`);
      }
    } catch (err) {
      setActiveTab("display");
      notify("error", err instanceof Error ? err.message : "Unable to update role.");
    }
  }

  function handleDeleteRole() {
    if (!tenant || !selectedRole || selectedRole.isSystem) return;
    const deletedName = selectedRole.name;
    mutate((s) => s.deleteTenantStudioRole(tenant.id, selectedRole.id));
    setSelectedRoleId(null);
    setConfirmDelete(false);
    const nextFallback = store.getTenantStudioRoles(tenant.id)[0] ?? null;
    setSelectedRoleId(nextFallback?.id ?? null);
    setDraft(nextFallback ? draftFromRole(nextFallback) : EMPTY_ROLE_DRAFT);
    notify("success", `Custom role "${deletedName}" deleted.`);
  }

  async function handleImportPermissionsFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const imported = normalizePermissionsPayload(JSON.parse(text));
      const merged = mergePermissions(permissions, imported);
      const addedCount = merged.length - permissions.length;
      saveCustomPermsToStorage(basePermissions, merged);
      notify(
        "success",
        `Loaded ${imported.length} permission(s) from ${file.name} (${addedCount} new added).`
      );
    } catch (error) {
      notify(
        "error",
        error instanceof Error ? error.message : "Unable to parse permissions JSON file."
      );
    }
  }

  function handleExportPermissionsJson() {
    const blob = new Blob([JSON.stringify(permissions, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "permissions.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  const hasEditor = isCreating || selectedRole !== null;
  const headerName = isCreating
    ? effectiveDraft.name.trim() || "New role"
    : (selectedRole?.name ?? "");
  const headerColor = isCreating
    ? effectiveDraft.color
    : selectedRole
      ? selectedRole.isSystem
        ? resolveRoleColor(selectedRole)
        : effectiveDraft.color
      : ROLE_COLORS[0];

  function renderRoleItem(role: TenantStudioRole) {
    const active = !isCreating && role.id === selectedRole?.id;
    const itemColor = resolveRoleColor(role);
    return (
      <li key={role.id}>
        <button
          type="button"
          data-testid={`role-row-${role.key}`}
          aria-current={active ? "true" : undefined}
          onClick={() => selectRole(role)}
          className={`role-studio-role-btn${active ? " is-active" : ""}`}
        >
          <span
            className="role-studio-role-dot"
            style={{ backgroundColor: itemColor }}
            aria-hidden="true"
          />
          <span className="role-studio-role-meta">
            <span className="role-studio-role-name">{role.name}</span>
            <span className="role-studio-role-sub">
              {role.scopeType} · {role.permissions.length} perms
            </span>
          </span>
          {role.isSystem ? (
            <span className="role-studio-lock" aria-label="System preset">
              <QrewIcon name="lock" size={13} />
            </span>
          ) : null}
        </button>
      </li>
    );
  }

  return (
    <div className="role-studio-page">
      <div className="role-studio-header">
        <div className="page-title-group">
          <h1 className="page-title">Roles &amp; Permissions</h1>
        </div>
        <div className="role-studio-header-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={handleImportPermissionsFile}
          />
          <button
            type="button"
            className="qrew-btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <QrewIcon name="upload" size={14} />
            <span>Import permissions JSON</span>
          </button>
          <button
            type="button"
            className="qrew-btn-secondary"
            onClick={handleExportPermissionsJson}
          >
            <QrewIcon name="download" size={14} />
            <span>Export JSON ({permissions.length})</span>
          </button>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className={`role-studio-notice ${notice.type === "error" ? "is-error" : "is-success"}`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
            className="role-studio-notice-close"
          >
            <QrewIcon name="close" size={14} />
          </button>
        </div>
      ) : null}

      <section id="roles" className="qrew-card-surface" data-testid="roles-panel">
        <div className="role-studio-panel-header">
          <div className="role-studio-panel-brand">
            <div className="role-studio-panel-icon">
              <QrewIcon name="roles" size={16} />
            </div>
            <div>
              <h2 className="role-studio-panel-title">Roles</h2>
              <p className="role-studio-panel-desc">
                Each role is a named set of permissions from the bundled JSON catalog. Custom roles
                can be assigned to tenant members.
              </p>
            </div>
          </div>
          <span className="role-studio-count-pill">
            {roles.filter((r) => !r.isSystem).length} custom ·{" "}
            {roles.filter((r) => r.isSystem).length} system
          </span>
        </div>

        <div className="role-studio-split">
          <aside className="role-studio-rail">
            <button
              type="button"
              onClick={startCreate}
              className="qrew-btn-primary"
              style={{ width: "100%" }}
              data-testid="create-role-btn"
            >
              <QrewIcon name="plus" size={15} />
              <span>Create role</span>
            </button>

            <div className="role-studio-search-wrap">
              <QrewIcon name="search" size={14} className="role-studio-search-icon" />
              <input
                type="text"
                aria-label="Filter roles"
                placeholder="Search roles"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                className="qrew-input role-studio-search-input"
              />
            </div>

            <nav aria-label="Roles" className="role-studio-nav">
              {isCreating ? (
                <div className="role-studio-role-btn is-active">
                  <span
                    className="role-studio-role-dot"
                    style={{ backgroundColor: headerColor }}
                    aria-hidden="true"
                  />
                  <span className="role-studio-role-meta">
                    <span className="role-studio-role-name">{headerName}</span>
                  </span>
                </div>
              ) : null}

              {customRoles.length > 0 ? (
                <div>
                  <h3 className="role-studio-group-heading">
                    Custom roles — {customRoles.length}
                  </h3>
                  <ul className="role-studio-list">{customRoles.map(renderRoleItem)}</ul>
                </div>
              ) : null}

              {systemRoles.length > 0 ? (
                <div>
                  <h3 className="role-studio-group-heading">
                    System presets — {systemRoles.length}
                  </h3>
                  <ul className="role-studio-list">{systemRoles.map(renderRoleItem)}</ul>
                </div>
              ) : null}

              {filteredRoles.length === 0 ? (
                <p className="role-studio-empty-rail">No roles match your search.</p>
              ) : null}
            </nav>
          </aside>

          <div className="role-studio-editor">
            {!hasEditor ? (
              <div className="role-studio-empty-editor">
                Select a role to view its permissions, or create a new one.
              </div>
            ) : (
              <>
                <div className="role-studio-editor-top">
                  <div className="role-studio-editor-title-wrap">
                    <span
                      className="role-studio-role-dot is-lg"
                      style={{ backgroundColor: headerColor }}
                      aria-hidden="true"
                    />
                    <h3 className="role-studio-editor-title">
                      {isCreating ? "Create role" : "Edit role"} — {headerName}
                    </h3>
                    <ScopeBadge value={editorScope} />
                  </div>

                  {selectedRole && !selectedRole.isSystem ? (
                    confirmDelete ? (
                      <div className="role-studio-confirm-delete">
                        <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                          Delete this role?
                        </span>
                        <button
                          type="button"
                          className="qrew-btn-danger-soft"
                          data-testid={`confirm-delete-role-${selectedRole.key}`}
                          onClick={handleDeleteRole}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="qrew-btn-compact"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="qrew-btn-danger-soft"
                        data-testid={`delete-role-${selectedRole.key}`}
                        onClick={() => setConfirmDelete(true)}
                      >
                        <QrewIcon name="trash" size={13} />
                        <span>Delete role</span>
                      </button>
                    )
                  ) : null}
                </div>

                <div
                  role="tablist"
                  aria-label="Role editor sections"
                  className="role-studio-tabs"
                >
                  {(
                    [
                      { id: "display", label: "Display" },
                      { id: "permissions", label: `Permissions (${effectiveDraft.permissions.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      id={`role-tab-${tab.id}`}
                      aria-selected={activeTab === tab.id}
                      aria-controls={`role-tabpanel-${tab.id}`}
                      data-testid={`role-tab-${tab.id}`}
                      onClick={() => setActiveTab(tab.id)}
                      className={`role-studio-tab${activeTab === tab.id ? " is-active" : ""}`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {isReadOnly ? (
                  <div className="role-studio-readonly-banner">
                    <QrewIcon name="lock" size={14} />
                    <span>
                      System preset roles are read-only. Create a custom role to define your own
                      permission set.
                    </span>
                  </div>
                ) : null}

                <div className="role-studio-tabpanel-wrap">
                  {activeTab === "display" ? (
                    <div
                      role="tabpanel"
                      id="role-tabpanel-display"
                      aria-labelledby="role-tab-display"
                      className="role-studio-display-form"
                    >
                      <div className="role-studio-field">
                        <label htmlFor="custom-role-name" className="qrew-label">
                          Role name
                        </label>
                        <input
                          id="custom-role-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={100}
                          disabled={isReadOnly}
                          value={effectiveDraft.name}
                          onChange={(e) => {
                            const name = e.target.value;
                            setDraft((prev) => ({
                              ...(isCreating || !selectedRole || selectedRoleId === selectedRole.id
                                ? prev
                                : draftFromRole(selectedRole)),
                              name,
                              key: isCreating && !keyTouched ? slugifyRoleKey(name) : prev.key,
                            }));
                          }}
                          placeholder="Operations Lead"
                          className="qrew-input"
                        />
                      </div>

                      <div className="role-studio-field">
                        <label htmlFor="custom-role-key" className="qrew-label">
                          Role key
                        </label>
                        <input
                          id="custom-role-key"
                          type="text"
                          required
                          minLength={2}
                          maxLength={63}
                          disabled={!isCreating}
                          value={effectiveDraft.key}
                          onChange={(e) => {
                            setKeyTouched(true);
                            setDraft((prev) => ({ ...prev, key: e.target.value }));
                          }}
                          placeholder="ops-lead"
                          className="qrew-input is-mono"
                        />
                        <p className="role-studio-hint">
                          {isCreating
                            ? "Lowercase letters, numbers, hyphens or underscores. Cannot be changed later."
                            : "Role keys are permanent identifiers."}
                        </p>
                      </div>

                      <div className="role-studio-field">
                        <div className="role-studio-color-head">
                          <span className="qrew-label">Role color</span>
                          <code className="role-studio-color-code">{effectiveDraft.color}</code>
                        </div>
                        <div className="role-studio-swatches">
                          {ROLE_COLORS.map((hex) => {
                            const selected =
                              effectiveDraft.color.toLowerCase() === hex.toLowerCase();
                            return (
                              <button
                                key={hex}
                                type="button"
                                disabled={isReadOnly}
                                aria-label={`Select role color ${hex}`}
                                aria-pressed={selected}
                                data-testid={`role-color-swatch-${hex.slice(1)}`}
                                onClick={() =>
                                  setDraft((prev) => ({
                                    ...(isCreating ||
                                    !selectedRole ||
                                    selectedRoleId === selectedRole.id
                                      ? prev
                                      : draftFromRole(selectedRole)),
                                    color: hex,
                                  }))
                                }
                                style={{ backgroundColor: hex }}
                                className={`role-studio-swatch${selected ? " is-selected" : ""}`}
                              >
                                {selected ? <QrewIcon name="check" size={14} /> : null}
                              </button>
                            );
                          })}

                          <label
                            className={`role-studio-color-custom${isReadOnly ? " is-disabled" : ""}`}
                          >
                            <input
                              type="color"
                              aria-label="Custom role color"
                              data-testid="role-color-picker"
                              disabled={isReadOnly}
                              value={effectiveDraft.color}
                              onChange={(e) =>
                                setDraft((prev) => ({
                                  ...(isCreating ||
                                  !selectedRole ||
                                  selectedRoleId === selectedRole.id
                                    ? prev
                                    : draftFromRole(selectedRole)),
                                  color: e.target.value,
                                }))
                              }
                              className="role-studio-color-input"
                            />
                            <span>Custom</span>
                          </label>
                        </div>
                      </div>

                      <div className="role-studio-scope-grid">
                        <div className="role-studio-field">
                          <label htmlFor="custom-role-scope" className="qrew-label">
                            Role scope
                          </label>
                          <select
                            id="custom-role-scope"
                            value={effectiveDraft.scopeType}
                            disabled={!isCreating}
                            onChange={(e) => {
                              const scopeType = e.target.value as RoleScope;
                              setDraft((prev) => ({
                                ...prev,
                                scopeType,
                                officeId: "",
                                permissions: prev.permissions.filter((key) => {
                                  const perm = permissions.find((p) => p.key === key);
                                  return perm ? isEligible(perm, scopeType) : false;
                                }),
                              }));
                            }}
                            className="qrew-select"
                          >
                            <option value="tenant">Tenant-wide</option>
                            <option value="office">Office-scoped</option>
                          </select>
                        </div>

                        {effectiveDraft.scopeType === "office" && offices.length > 0 ? (
                          <div className="role-studio-field">
                            <label htmlFor="custom-role-office" className="qrew-label">
                              Specific office (optional)
                            </label>
                            <select
                              id="custom-role-office"
                              value={effectiveDraft.officeId}
                              disabled={!isCreating}
                              onChange={(e) =>
                                setDraft((prev) => ({ ...prev, officeId: e.target.value }))
                              }
                              className="qrew-select"
                            >
                              <option value="">All offices in tenant</option>
                              {offices.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : null}
                      </div>

                      {isCreating ? (
                        <div>
                          <button
                            type="button"
                            className="qrew-btn-secondary"
                            onClick={() => setActiveTab("permissions")}
                          >
                            <QrewIcon name="roles" size={15} />
                            <span>Next: choose permissions</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div
                      role="tabpanel"
                      id="role-tabpanel-permissions"
                      aria-labelledby="role-tab-permissions"
                      className="role-studio-perms-panel"
                    >
                      <div className="role-studio-perms-toolbar">
                        <div className="role-studio-perms-search">
                          <QrewIcon name="search" size={14} className="role-studio-search-icon" />
                          <input
                            id="perm-filter"
                            type="text"
                            aria-label="Search permissions"
                            value={permFilter}
                            onChange={(e) => setPermFilter(e.target.value)}
                            placeholder="Search permissions"
                            className="qrew-input role-studio-search-input"
                          />
                        </div>
                        <button
                          type="button"
                          aria-pressed={showSelectedOnly}
                          data-testid="show-selected-permissions-btn"
                          onClick={() => setShowSelectedOnly((prev) => !prev)}
                          className={`role-studio-selected-btn${showSelectedOnly ? " is-active" : ""}`}
                        >
                          <QrewIcon name="filter" size={14} />
                          <span>Selected only ({effectiveDraft.permissions.length})</span>
                        </button>
                        {!isReadOnly && effectiveDraft.permissions.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => setRolePermissions([])}
                            className="role-studio-link-btn"
                          >
                            Clear permissions
                          </button>
                        ) : null}
                      </div>

                      {permissionGroups.length === 0 ? (
                        <p
                          style={{
                            padding: "24px 0",
                            textAlign: "center",
                            fontSize: "12.5px",
                            color: "var(--text-muted)",
                          }}
                        >
                          {showSelectedOnly
                            ? "No selected permissions to show."
                            : "No matching permissions."}
                        </p>
                      ) : (
                        permissionGroups.map(({ moduleKey, all, items }) => {
                          const enabledCount = all.filter((p) => selectedSet.has(p.key)).length;
                          const collapsed = collapsedGroups.has(moduleKey) && !permFilter.trim();
                          const allEnabled = enabledCount === all.length;
                          return (
                            <div key={moduleKey} className="role-studio-perm-group">
                              <div className="role-studio-perm-group-head">
                                <button
                                  type="button"
                                  aria-expanded={!collapsed}
                                  onClick={() => toggleGroupCollapsed(moduleKey)}
                                  className="role-studio-perm-group-toggle"
                                >
                                  <QrewIcon
                                    name={collapsed ? "chevronRight" : "chevronDown"}
                                    size={14}
                                  />
                                  <span>{moduleKey}</span>
                                  <span className="role-studio-perm-group-count">
                                    · {enabledCount}/{all.length}
                                  </span>
                                </button>
                                {!isReadOnly ? (
                                  <button
                                    type="button"
                                    onClick={() => setGroup(all, !allEnabled)}
                                    className="role-studio-link-btn"
                                  >
                                    {allEnabled ? "Disable all" : "Enable all"}
                                  </button>
                                ) : null}
                              </div>
                              {collapsed ? null : (
                                <ul className="role-studio-perm-list">
                                  {items.map((perm) => (
                                    <li key={perm.key}>
                                      <label className="role-studio-perm-row">
                                        <span className="role-studio-perm-text">
                                          <code className="role-studio-perm-key">{perm.key}</code>
                                          <span className="role-studio-perm-desc">
                                            {perm.description}
                                          </span>
                                        </span>
                                        <input
                                          type="checkbox"
                                          role="switch"
                                          aria-checked={selectedSet.has(perm.key)}
                                          aria-label={perm.key}
                                          className="qrew-switch"
                                          disabled={isReadOnly}
                                          checked={selectedSet.has(perm.key)}
                                          onChange={() => togglePermission(perm.key)}
                                        />
                                      </label>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {isCreating ? (
                  <div className="role-studio-sticky-bar">
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                      {effectiveDraft.permissions.length} permission
                      {effectiveDraft.permissions.length === 1 ? "" : "s"} selected
                    </span>
                    <div className="role-studio-sticky-actions">
                      <button type="button" className="qrew-btn-secondary" onClick={cancelCreate}>
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="qrew-btn-primary"
                        data-testid="create-custom-role-btn"
                        onClick={handleCreateRole}
                      >
                        <QrewIcon name="plus" size={14} />
                        <span>Create role</span>
                      </button>
                    </div>
                  </div>
                ) : isDirty ? (
                  <div className="role-studio-sticky-bar" data-testid="role-unsaved-bar">
                    <span style={{ fontSize: "12.5px", fontWeight: 500, color: "var(--text-primary)" }}>
                      Careful — you have unsaved changes!
                    </span>
                    <div className="role-studio-sticky-actions">
                      <button type="button" className="qrew-btn-secondary" onClick={resetDraft}>
                        Reset
                      </button>
                      <button
                        type="button"
                        className="qrew-btn-primary"
                        data-testid="save-role-btn"
                        onClick={handleSaveEdit}
                      >
                        Save changes
                      </button>
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
