"use client";

import React, { useMemo, useState } from "react";
import { usePermissionCatalog, isApiError } from "@/api";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Skeleton, Stack } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import {
  applyCatalogPermissionToggle,
  isCatalogPermissionGranted,
  type PermissionAccessType,
} from "@/contracts";
import type { RoleDefinition } from "@/lib/types";
import { DEFAULT_CONTEXT_IDS } from "@/lib/routes";
import "./office-roles.css";

const ROLE_COLORS = [
  { label: "Blurple", hex: "#5865F2" },
  { label: "Ocean Blue", hex: "#2563EB" },
  { label: "Maritime Teal", hex: "#0D9488" },
  { label: "Emerald", hex: "#16A34A" },
  { label: "Amber", hex: "#EA580C" },
  { label: "Crimson", hex: "#DA373C" },
  { label: "Executive Slate", hex: "#475569" },
] as const;

const TYPE_LABELS: Record<PermissionAccessType, string> = {
  read: "View",
  write: "Modify",
  danger: "Destructive",
};

const ACCESS_TYPES: Array<{ id: PermissionAccessType; label: string }> = [
  { id: "read", label: "View" },
  { id: "write", label: "Modify" },
  { id: "danger", label: "Destructive" },
];

function TinySvg({
  name,
  size = 14,
}: {
  name: "check" | "x" | "lock" | "shield" | "search";
  size?: number;
}) {
  if (name === "check") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polyline points="20 6 9 17 4 12" />
      </svg>
    );
  }
  if (name === "x") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </svg>
    );
  }
  if (name === "lock") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    );
  }
  if (name === "search") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function CreateOfficeRoleModalContent({
  officeId,
  tenantId,
  onCreated,
  onCancel,
}: {
  officeId: string;
  tenantId: string;
  onCreated: (roleId: string) => void;
  onCancel: () => void;
}) {
  const { store, mutate } = useQrewStore();
  const { showToast, closeModal } = useUiFeedback();
  const roles = store.getOfficeRoles(officeId, tenantId);
  const baseline = roles.find((r) => r.key === "office_member") || roles[0];

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [templateRoleId, setTemplateRoleId] = useState(baseline?.id || "");
  const [color, setColor] = useState("#5865F2");

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const tpl = templateRoleId ? roles.find((r) => r.id === templateRoleId) : null;
    try {
      const created = mutate((s) =>
        s.createOfficeRole({
          name,
          description,
          color,
          tenantId,
          officeId,
          permissions: tpl ? [...tpl.permissions] : [],
        })
      );
      onCreated(created.id);
      closeModal();
      showToast(`Created custom office role "${created.name}"`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create office role", "danger");
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div
            style={{
              background: "var(--bg-subtle)",
              border: "1px solid var(--border-default)",
              borderRadius: "8px",
              padding: "10px 14px",
              fontSize: "12px",
              color: "var(--text-muted)",
              lineHeight: 1.45,
            }}
          >
            Custom roles created here are strictly isolated to this Tenant &amp; Office boundary (
            <code>
              {tenantId} / {officeId}
            </code>{" "}
            per ADR-0003).
          </div>

          <div>
            <label
              className="form-label"
              style={{ fontSize: "12.5px", fontWeight: 600, display: "block", marginBottom: "5px" }}
            >
              Role Name <span style={{ color: "var(--status-danger)" }}>*</span>
            </label>
            <input
              type="text"
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Customs Compliance Lead, Gate Inspector"
              style={{ width: "100%", boxSizing: "border-box", fontWeight: 600 }}
              required
            />
          </div>

          <div>
            <label
              className="form-label"
              style={{ fontSize: "12.5px", fontWeight: 600, display: "block", marginBottom: "5px" }}
            >
              Description
            </label>
            <textarea
              className="form-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what members with this office role can inspect and approve..."
              style={{ width: "100%", boxSizing: "border-box" }}
            />
          </div>

          <div>
            <label
              className="form-label"
              style={{ fontSize: "12.5px", fontWeight: 600, display: "block", marginBottom: "5px" }}
            >
              Inherit Starter Permissions From
            </label>
            <select
              className="form-input"
              value={templateRoleId}
              onChange={(e) => setTemplateRoleId(e.target.value)}
              style={{ width: "100%", boxSizing: "border-box" }}
            >
              <option value="">Empty (0 permissions)</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.permissions.length} perms)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              className="form-label"
              style={{ fontSize: "12.5px", fontWeight: 600, display: "block", marginBottom: "8px" }}
            >
              Role Accent Color
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              {ROLE_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={c.label}
                  onClick={() => setColor(c.hex)}
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    border: "2px solid transparent",
                    background: c.hex,
                    cursor: "pointer",
                    padding: 0,
                    boxShadow: color === c.hex ? `0 0 0 2px #ffffff, 0 0 0 4px ${c.hex}` : "none",
                  }}
                />
              ))}
            </div>
          </div>
        </form>
      </div>

      <div className="modal-footer">
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", width: "100%" }}>
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ background: "#5865F2", borderColor: "#5865F2", color: "#FFFFFF" }}
            onClick={() => handleSubmit()}
          >
            <QrewIcon name="check" /> Create Role
          </button>
        </div>
      </div>
    </>
  );
}

function RoleDisplaySettingsPanel({
  role,
  tenantId,
}: {
  role: RoleDefinition;
  tenantId: string;
}) {
  const { mutate } = useQrewStore();
  const { showToast } = useUiFeedback();
  const initialColor = (role.color || "#5865F2").toUpperCase();

  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description || "");
  const [color, setColor] = useState(initialColor);

  const handleSave = () => {
    try {
      mutate((s) =>
        s.updateOfficeRole(role.id, {
          ...(!role.isSystem ? { name } : {}),
          description,
          color,
        })
      );
      showToast(`Saved display settings for ${role.isSystem ? role.name : name}`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save display settings", "danger");
    }
  };

  return (
    <div className="orp-card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: "14px" }}>
        <div>
          <label
            className="form-label"
            style={{ fontSize: "12px", fontWeight: 600, display: "block", marginBottom: "5px" }}
          >
            Role Name {role.isSystem ? "(System Protected)" : ""}
          </label>
          <input
            type="text"
            className="form-input"
            value={name}
            disabled={Boolean(role.isSystem)}
            onChange={(e) => setName(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", fontWeight: 600 }}
          />
        </div>
        <div>
          <label
            className="form-label"
            style={{ fontSize: "12px", fontWeight: 600, display: "block", marginBottom: "5px" }}
          >
            Canonical Role Key
          </label>
          <input
            type="text"
            className="form-input"
            value={role.key || role.id}
            disabled
            style={{ width: "100%", boxSizing: "border-box", fontFamily: "var(--orp-mono)" }}
          />
        </div>
      </div>

      <div>
        <label
          className="form-label"
          style={{ fontSize: "12px", fontWeight: 600, display: "block", marginBottom: "5px" }}
        >
          Role Description
        </label>
        <textarea
          className="form-input"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          style={{ width: "100%", boxSizing: "border-box" }}
        />
      </div>

      <div>
        <label
          className="form-label"
          style={{ fontSize: "12px", fontWeight: 600, display: "block", marginBottom: "8px" }}
        >
          Discord Role Color
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
          {ROLE_COLORS.map((c) => {
            const isActive = color === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                className={`orp-swatch${isActive ? " is-active" : ""}`}
                title={c.label}
                style={{
                  background: c.hex,
                  ["--local-swatch-ring" as string]: c.hex,
                }}
                onClick={() => setColor(c.hex)}
              />
            );
          })}
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value.toUpperCase())}
            style={{
              width: "32px",
              height: "30px",
              padding: 0,
              border: "none",
              background: "transparent",
              cursor: "pointer",
            }}
          />
          <code className="orp-key">{color}</code>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          className="btn btn-primary"
          style={{ background: color, borderColor: color, color: "#FFFFFF" }}
          onClick={handleSave}
        >
          <QrewIcon name="check" /> Save Display Settings
        </button>
      </div>

      <div style={{ borderTop: "1px solid var(--orp-divider)", paddingTop: "16px" }}>
        <h4
          style={{
            margin: "0 0 8px",
            fontSize: "13px",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            color: "var(--orp-muted)",
          }}
        >
          Qrew Authorization &amp; Scope Policy (Docs Reference)
        </h4>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "10px",
            fontSize: "12px",
            color: "var(--orp-muted)",
            lineHeight: 1.45,
          }}
        >
          <div
            style={{
              background: "var(--orp-panel-soft)",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid var(--orp-divider)",
            }}
          >
            <strong style={{ color: "var(--orp-text)", display: "block", marginBottom: "3px" }}>
              ADR-0002: Authn / Authz Separation
            </strong>
            Better Auth emits session identity only with zero role claims.{" "}
            <code>AuthorizationEngine.authorize()</code> evaluates these permission grants live per
            request.
          </div>
          <div
            style={{
              background: "var(--orp-panel-soft)",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid var(--orp-divider)",
            }}
          >
            <strong style={{ color: "var(--orp-text)", display: "block", marginBottom: "3px" }}>
              ADR-0003 &amp; ADR-0007: Composite Boundary
            </strong>
            Office assignments bind <code>(tenant_id, office_id)</code> and{" "}
            <code>(tenant_id, membership_id)</code> strictly within <code>{tenantId}</code>.
          </div>
          <div
            style={{
              background: "var(--orp-panel-soft)",
              padding: "10px 12px",
              borderRadius: "8px",
              border: "1px solid var(--orp-divider)",
            }}
          >
            <strong style={{ color: "var(--orp-text)", display: "block", marginBottom: "3px" }}>
              ADR-0006 &amp; Glossary: Principal + Plan Decoupling
            </strong>
            Platform operators (<code>admin</code>) are blocked from customer office roles, and
            Subscription Entitlements remain separate from RBAC permissions.
          </div>
        </div>
      </div>
    </div>
  );
}

export function OfficeRolesPermissionsView({
  officeId,
  tenantId,
}: {
  officeId: string;
  tenantId: string;
}) {
  const { store, version, mutate } = useQrewStore();
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [activeTab, setActiveTab] = useState<"permissions" | "members" | "display">("permissions");
  const [activeFilter, setActiveFilter] = useState<"all" | PermissionAccessType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState("");

  const office = version >= 0 ? store.getOfficeById(officeId) : null;
  const effectiveTenantId = tenantId || office?.tenantId || DEFAULT_CONTEXT_IDS.tenantId;
  const tenant = version >= 0 ? store.getTenantById(effectiveTenantId) : null;
  const roles = version >= 0 ? store.getOfficeRoles(officeId, effectiveTenantId) : [];
  const activeRole = roles.find((r) => r.id === selectedRoleId) || roles[0] || null;

  const systemRoles = roles.filter((r) => r.isSystem);
  const customRoles = roles.filter((r) => !r.isSystem);

  const officeStaff = version >= 0 ? store.getOfficeStaff(officeId) : [];
  const tenantMembers = version >= 0 ? store.getTenantMembers(effectiveTenantId) : [];
  const tenantRoleByUserId = new Map(tenantMembers.map((tm) => [tm.userId, tm.tenantRole]));

  const roleStaffMembers = activeRole
    ? officeStaff.filter((os) => os.officeRole === activeRole.name)
    : [];

  const assignedUserIds = new Set(officeStaff.map((os) => os.userId));
  const eligibleTenantMembers = tenantMembers.filter(
    (tm) => !assignedUserIds.has(tm.userId) && tm.user.platformRole !== "Platform Owner"
  );
  const resolvedCandidateId = eligibleTenantMembers.some((tm) => tm.userId === selectedCandidateId)
    ? selectedCandidateId
    : eligibleTenantMembers[0]?.userId || "";

  const catalogQuery = usePermissionCatalog({ scope: "office" });
  const officeCatalogScope = catalogQuery.data?.scopes[0];
  const categoriesEntries = useMemo(
    () => (officeCatalogScope?.categories ?? []).map((cat) => [cat.name, cat.permissions] as const),
    [officeCatalogScope]
  );
  const allCatalogPerms = useMemo(() => categoriesEntries.flatMap(([, list]) => list), [categoriesEntries]);
  const grantedSet = new Set(activeRole?.permissions || []);
  const isGranted = (perm: (typeof allCatalogPerms)[number]) => isCatalogPermissionGranted(perm, grantedSet);
  const grantedCatalogCount = allCatalogPerms.filter(isGranted).length;
  const roleColor = activeRole?.color || "#5865F2";

  const queryLower = searchQuery.toLowerCase().trim();
  const filteredCategories = categoriesEntries
    .map(([catName, perms]) => {
      const visible = perms.filter((p) => {
        const typeMatch = activeFilter === "all" || p.type === activeFilter;
        const textMatch =
          !queryLower ||
          `${p.key} ${p.title} ${p.description} ${p.legacyKeys.join(" ")}`.toLowerCase().includes(queryLower);
        return typeMatch && textMatch;
      });
      return { catName, perms, visible };
    })
    .filter((c) => c.visible.length > 0);

  const allVisiblePerms = filteredCategories.flatMap((c) => c.visible);
  const allVisibleGranted = allVisiblePerms.length > 0 && allVisiblePerms.every(isGranted);

  const toggleOfficePerms = (perms: typeof allCatalogPerms, grant: boolean) => {
    if (!activeRole) return;
    const nextPermissions = applyCatalogPermissionToggle(activeRole.permissions, perms, grant);
    mutate((s) => s.updateOfficeRole(activeRole.id, { permissions: nextPermissions }));
  };

  const handleOpenCreateRoleModal = () => {
    openModal({
      title: "Create Custom Office Role",
      maxWidth: "520px",
      content: (
        <CreateOfficeRoleModalContent
          officeId={officeId}
          tenantId={effectiveTenantId}
          onCreated={(roleId) => {
            setSelectedRoleId(roleId);
            setActiveTab("permissions");
          }}
          onCancel={closeModal}
        />
      ),
    });
  };

  const handleDuplicateRole = () => {
    if (!activeRole) return;
    const copy = mutate((s) => s.duplicateOfficeRole(activeRole.id, effectiveTenantId, officeId));
    setSelectedRoleId(copy.id);
    showToast(`Duplicated role as "${copy.name}"`, "success");
  };

  const handleResetRole = () => {
    if (!activeRole) return;
    mutate((s) => s.resetOfficeRoleToDefault(activeRole.id));
    showToast(`Reset "${activeRole.name}" permissions to factory baseline`, "success");
  };

  const handleDeleteRole = () => {
    if (!activeRole || activeRole.isSystem) return;
    confirmDialog({
      title: `Delete "${activeRole.name}"?`,
      message:
        roleStaffMembers.length > 0
          ? `${roleStaffMembers.length} staff member(s) in this office hold "${activeRole.name}". Deleting it will safely reassign them to "Office Staff".`
          : `Remove custom office role "${activeRole.name}" from ${office?.name || officeId}?`,
      confirmText: "Delete Role",
      confirmClass: "btn-danger",
      onConfirm: () => {
        const res = mutate((s) => s.deleteOfficeRole(activeRole.id, "Office Staff"));
        setSelectedRoleId("");
        showToast(`Removed "${res.deletedName}"`, "success");
      },
    });
  };

  return (
    <div className="orp-root">
      <div className="orp-topbar">
        <div>
          <div className="orp-title-row">
            <div className="orp-title-badge">
              <TinySvg name="shield" size={20} />
            </div>
            <div>
              <h1>Roles &amp; Permissions</h1>
              <p className="orp-subtitle">
                Configure scoped RBAC roles and atomic capabilities for{" "}
                <strong>{office?.name || officeId}</strong>
              </p>
            </div>
          </div>
          <div className="orp-scope-pills">
            <span className="orp-scope-pill">
              Scope: <code>office</code>
            </span>
            <span className="orp-scope-pill">
              Composite Boundary:{" "}
              <code>
                {effectiveTenantId} / {officeId}
              </code>
            </span>
            <span className="orp-scope-pill">
              Plan Entitlements: <code>{tenant?.plan || "Enterprise"} (Decoupled)</code>
            </span>
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ background: "#5865F2", borderColor: "#5865F2", color: "#FFFFFF" }}
            onClick={handleOpenCreateRoleModal}
          >
            <QrewIcon name="plus" />
            <span>Create Role</span>
          </button>
        </div>
      </div>

      <div className="orp-workspace">
        {/* Left Role Selector Sidebar */}
        <aside className="orp-sidebar" aria-label="Office roles list">
          <div>
            <div className="orp-side-group-label">
              <span>System Roles</span>
              <span>{systemRoles.length}</span>
            </div>
            <div className="orp-role-list">
              {systemRoles.map((role) => {
                const cnt = officeStaff.filter((os) => os.officeRole === role.name).length;
                const isActive = activeRole?.id === role.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    className={`orp-role-item${isActive ? " is-active" : ""}`}
                    onClick={() => setSelectedRoleId(role.id)}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                      <span
                        className="orp-role-dot"
                        style={{ background: role.color || "#2563EB" }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="orp-role-name">{role.name}</div>
                        <div className="orp-role-meta">
                          {cnt} {cnt === 1 ? "member" : "members"} &bull; {role.permissions.length}{" "}
                          perms
                        </div>
                      </div>
                    </div>
                    <span
                      title={`System role (${role.key || role.id})`}
                      style={{ color: "var(--orp-muted)", flexShrink: 0 }}
                    >
                      <TinySvg name="lock" size={13} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--orp-divider)", paddingTop: "12px" }}>
            <div className="orp-side-group-label">
              <span>Custom Roles</span>
              <span>{customRoles.length}</span>
            </div>
            {customRoles.length === 0 ? (
              <div
                style={{
                  fontSize: "12px",
                  color: "var(--orp-muted)",
                  padding: "8px 6px",
                  lineHeight: 1.4,
                }}
              >
                No custom roles in this office yet. Create one to tailor least-privilege access.
              </div>
            ) : (
              <div className="orp-role-list">
                {customRoles.map((role) => {
                  const cnt = officeStaff.filter((os) => os.officeRole === role.name).length;
                  const isActive = activeRole?.id === role.id;
                  return (
                    <button
                      key={role.id}
                      type="button"
                      className={`orp-role-item${isActive ? " is-active" : ""}`}
                      onClick={() => setSelectedRoleId(role.id)}
                    >
                      <div
                        style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}
                      >
                        <span
                          className="orp-role-dot"
                          style={{ background: role.color || "#5865F2" }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="orp-role-name">{role.name}</div>
                          <div className="orp-role-meta">
                            {cnt} {cnt === 1 ? "member" : "members"} &bull; {role.permissions.length}{" "}
                            perms
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Role Studio Panel */}
        {activeRole ? (
          <div className="orp-editor">
            <div className="orp-role-header" style={{ borderTop: `4px solid ${roleColor}` }}>
              <div className="orp-role-header-top">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      flexWrap: "wrap",
                      marginBottom: "5px",
                    }}
                  >
                    <span className="orp-role-dot" style={{ background: roleColor }} />
                    <h2
                      style={{
                        margin: 0,
                        fontSize: "19px",
                        fontWeight: 800,
                        color: "var(--orp-text)",
                      }}
                    >
                      {activeRole.name}
                    </h2>
                    <code className="orp-key">{activeRole.key || activeRole.id}</code>
                    {activeRole.isSystem ? (
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: "var(--orp-input)",
                          color: "var(--orp-muted)",
                          textTransform: "uppercase",
                        }}
                      >
                        System Role
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: `${roleColor}22`,
                          color: roleColor,
                          textTransform: "uppercase",
                        }}
                      >
                        Custom Office Role
                      </span>
                    )}
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "13px",
                      color: "var(--orp-muted)",
                      lineHeight: 1.45,
                    }}
                  >
                    {activeRole.description}
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ height: "32px", fontSize: "12px" }}
                    onClick={handleDuplicateRole}
                  >
                    Duplicate
                  </button>
                  {activeRole.isSystem ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{
                        height: "32px",
                        fontSize: "12px",
                        border: "1px solid var(--orp-divider)",
                      }}
                      onClick={handleResetRole}
                    >
                      Reset Baseline
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{
                        height: "32px",
                        fontSize: "12px",
                        color: "var(--orp-danger)",
                        border: "1px solid rgba(218,55,60,0.35)",
                      }}
                      onClick={handleDeleteRole}
                    >
                      Delete Role
                    </button>
                  )}
                </div>
              </div>

              <div className="orp-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "permissions"}
                  className={`orp-tab${activeTab === "permissions" ? " is-active" : ""}`}
                  onClick={() => setActiveTab("permissions")}
                >
                  <span>Permissions</span>
                  <span className="orp-tab-count">
                    {catalogQuery.data ? `${grantedCatalogCount} / ${allCatalogPerms.length}` : activeRole.permissions.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "members"}
                  className={`orp-tab${activeTab === "members" ? " is-active" : ""}`}
                  onClick={() => setActiveTab("members")}
                >
                  <span>Manage Members</span>
                  <span className="orp-tab-count">{roleStaffMembers.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "display"}
                  className={`orp-tab${activeTab === "display" ? " is-active" : ""}`}
                  onClick={() => setActiveTab("display")}
                >
                  <span>Display &amp; Policy</span>
                </button>
              </div>
            </div>

            {activeTab === "permissions" ? (
              catalogQuery.isPending ? (
                <Stack gap="3" role="status" aria-live="polite" aria-busy="true">
                  <Skeleton variant="rect" height="var(--space-16)" />
                  <Skeleton variant="rect" height="calc(var(--space-16) * 2)" />
                </Stack>
              ) : catalogQuery.isError && !catalogQuery.data ? (
                isApiError(catalogQuery.error) && catalogQuery.error.isForbidden ? (
                  <Alert
                    variant="warning"
                    title="You don't have access to the office permission catalog"
                    description="Viewing catalog capabilities requires role-studio access."
                  />
                ) : (
                  <Alert
                    variant="danger"
                    title="Couldn't load office permission catalog"
                    description={catalogQuery.error.message}
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void catalogQuery.refetch()}
                        loading={catalogQuery.isFetching}
                      >
                        Retry
                      </Button>
                    }
                  />
                )
              ) : (
              <>
                <div className="orp-controls">
                  <div className="orp-search">
                    <TinySvg name="search" size={15} />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={`Search ${allCatalogPerms.length} office permissions...`}
                    />
                  </div>
                  <div className="orp-seg">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "read", label: "View" },
                        { id: "write", label: "Modify" },
                        { id: "danger", label: "Destructive" },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        className={activeFilter === btn.id ? "is-active" : undefined}
                        onClick={() => setActiveFilter(btn.id)}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                  <div
                    style={{
                      marginLeft: "auto",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--orp-muted)" }}>
                      {grantedCatalogCount} of {allCatalogPerms.length} granted
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={allVisiblePerms.length === 0}
                      style={{
                        height: "32px",
                        fontSize: "12px",
                        background: "#5865F2",
                        borderColor: "#5865F2",
                        color: "#FFFFFF",
                      }}
                      onClick={() => {
                        toggleOfficePerms(allVisiblePerms, !allVisibleGranted);
                        showToast(
                          `${allVisibleGranted ? "Revoked" : "Granted"} ${allVisiblePerms.length} permissions for ${activeRole.name}`,
                          "info"
                        );
                      }}
                    >
                      {allVisibleGranted
                        ? "Revoke Shown"
                        : `Grant ${searchQuery || activeFilter !== "all" ? allVisiblePerms.length : "All"}`}
                    </button>
                  </div>
                </div>

                {filteredCategories.length === 0 ? (
                  <div
                    className="orp-card"
                    style={{ textAlign: "center", color: "var(--orp-muted)", padding: "36px 20px" }}
                  >
                    No permissions match your filter in this role.
                    <div style={{ marginTop: "10px" }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setSearchQuery("");
                          setActiveFilter("all");
                        }}
                      >
                        Clear Filters
                      </button>
                    </div>
                  </div>
                ) : (
                  filteredCategories.map(({ catName, perms, visible }) => {
                    const totalCatGranted = perms.filter(isGranted).length;
                    const visCatGranted = visible.filter(isGranted).length;
                    const allCatOn = visible.length > 0 && visCatGranted === visible.length;
                    const partialCat = visCatGranted > 0 && visCatGranted < visible.length;

                    return (
                      <section className="orp-cat" key={catName}>
                        <div className="orp-cat-head">
                          <div className="orp-cat-title-wrap">
                            <label
                              className="orp-switch"
                              title={`Toggle all permissions in ${catName}`}
                            >
                              <input
                                type="checkbox"
                                role="switch"
                                checked={allCatOn}
                                ref={(el) => {
                                  if (el) el.indeterminate = partialCat;
                                }}
                                onChange={(e) => toggleOfficePerms(visible, e.target.checked)}
                              />
                              <span className="orp-track" aria-hidden="true">
                                <span className="orp-thumb">
                                  <span className="orp-icon-off">
                                    <TinySvg name="x" size={9} />
                                  </span>
                                  <span className="orp-icon-partial">
                                    <i />
                                  </span>
                                  <span className="orp-icon-on">
                                    <TinySvg name="check" size={9} />
                                  </span>
                                </span>
                              </span>
                            </label>
                            <h3>{catName}</h3>
                            <span className={`orp-cat-stat${totalCatGranted > 0 ? " is-on" : ""}`}>
                              {totalCatGranted} / {perms.length}
                            </span>
                          </div>

                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                              flexWrap: "wrap",
                            }}
                          >
                            {ACCESS_TYPES.map((typeMeta) => {
                              const grp = visible.filter((p) => p.type === typeMeta.id);
                              if (grp.length === 0) return null;
                              const grpGranted = grp.filter(isGranted).length;
                              const grpAllOn = grpGranted === grp.length;
                              const grpPartial = grpGranted > 0 && grpGranted < grp.length;
                              const lbl = grpAllOn
                                ? `${typeMeta.label} (${grp.length}/${grp.length})`
                                : grpPartial
                                  ? `${typeMeta.label} (${grpGranted}/${grp.length})`
                                  : `${typeMeta.label} (${grp.length})`;

                              return (
                                <button
                                  key={typeMeta.id}
                                  type="button"
                                  className={`orp-chip-btn ${typeMeta.id}${grpAllOn ? " is-on" : ""}${grpPartial ? " is-partial" : ""}`}
                                  onClick={() => {
                                    toggleOfficePerms(grp, !grpAllOn);
                                    showToast(
                                      `${grpAllOn ? "Revoked" : "Granted"} ${grp.length} ${typeMeta.label} permissions in ${catName}`,
                                      "info"
                                    );
                                  }}
                                >
                                  <span className="orp-chip-pill" aria-hidden="true">
                                    <span className="orp-chip-thumb">
                                      <span className="orp-chip-off">
                                        <TinySvg name="x" size={7} />
                                      </span>
                                      <span className="orp-chip-dash" />
                                      <span className="orp-chip-on">
                                        <TinySvg name="check" size={7} />
                                      </span>
                                    </span>
                                  </span>
                                  <span>{lbl}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div>
                          {visible.map((p) => {
                            const isOn = isGranted(p);
                            const isSensitive = p.sensitive || /sensitive$/.test(p.key);
                            return (
                              <label key={p.key} className={`orp-row${isOn ? " is-on" : ""}`}>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "7px",
                                      flexWrap: "wrap",
                                    }}
                                  >
                                    <span className="orp-row-title">{p.title}</span>
                                    {isSensitive ? (
                                      <span
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: "4px",
                                          fontSize: "10px",
                                          fontWeight: 700,
                                          padding: "1px 6px",
                                          borderRadius: "4px",
                                          background: "var(--orp-warn-soft)",
                                          color: "var(--orp-warn)",
                                        }}
                                      >
                                        <TinySvg name="lock" size={10} /> Sensitive
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="orp-row-desc">{p.description}</div>
                                </div>

                                <div className="orp-row-ctrl">
                                  <code className="orp-key">{p.key}</code>
                                  <span className={`orp-type-pill ${p.type}`}>
                                    {TYPE_LABELS[p.type]}
                                  </span>
                                  <span className="orp-switch">
                                    <input
                                      type="checkbox"
                                      role="switch"
                                      aria-label={p.title}
                                      checked={isOn}
                                      onChange={() => toggleOfficePerms([p], !isOn)}
                                    />
                                    <span className="orp-track" aria-hidden="true">
                                      <span className="orp-thumb">
                                        <span className="orp-icon-off">
                                          <TinySvg name="x" size={9} />
                                        </span>
                                        <span className="orp-icon-on">
                                          <TinySvg name="check" size={9} />
                                        </span>
                                      </span>
                                    </span>
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })
                )}
              </>
              )
            ) : activeTab === "members" ? (
              <div className="orp-card" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: "16px",
                      fontWeight: 700,
                      color: "var(--orp-text)",
                    }}
                  >
                    Members Assigned to &ldquo;{activeRole.name}&rdquo;
                  </h3>
                  <p style={{ margin: "3px 0 0", fontSize: "12.5px", color: "var(--orp-muted)" }}>
                    Per ADR-0003 &amp; ADR-0007, only active members of parent tenant{" "}
                    <strong>{tenant?.name || effectiveTenantId}</strong> can hold office assignments
                    here.
                  </p>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: "10px",
                    alignItems: "center",
                    flexWrap: "wrap",
                    background: "var(--orp-panel-soft)",
                    padding: "12px 14px",
                    borderRadius: "10px",
                    border: "1px solid var(--orp-divider)",
                  }}
                >
                  <select
                    className="form-input"
                    value={resolvedCandidateId}
                    disabled={eligibleTenantMembers.length === 0}
                    onChange={(e) => setSelectedCandidateId(e.target.value)}
                    style={{ flex: 1, minWidth: "220px" }}
                  >
                    {eligibleTenantMembers.length === 0 ? (
                      <option value="">
                        All eligible parent tenant members already assigned in this office
                      </option>
                    ) : (
                      eligibleTenantMembers.map((tm) => (
                        <option key={tm.userId} value={tm.userId}>
                          {tm.user.name} ({tm.tenantRole})
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={eligibleTenantMembers.length === 0 || !resolvedCandidateId}
                    style={{ background: "#5865F2", borderColor: "#5865F2", color: "#FFFFFF" }}
                    onClick={() => {
                      if (!resolvedCandidateId) return;
                      try {
                        mutate((s) =>
                          s.addOfficeStaff(officeId, {
                            userId: resolvedCandidateId,
                            officeRole: activeRole.name,
                          })
                        );
                        showToast(`Assigned member to ${activeRole.name}`, "success");
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : "Could not assign member",
                          "danger"
                        );
                      }
                    }}
                  >
                    <QrewIcon name="plus" /> Assign to {activeRole.name}
                  </button>
                </div>

                {roleStaffMembers.length === 0 ? (
                  <div
                    style={{
                      padding: "26px",
                      textAlign: "center",
                      border: "1px dashed var(--orp-divider)",
                      borderRadius: "10px",
                      color: "var(--orp-muted)",
                      fontSize: "13px",
                    }}
                  >
                    No staff members in {office?.name || officeId} currently hold the{" "}
                    <strong>{activeRole.name}</strong> role.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {roleStaffMembers.map((m) => {
                      const tRole = tenantRoleByUserId.get(m.userId) || "Tenant Member";
                      const isOwnerAccount = tRole === "Tenant Admin" || tRole === "Tenant Owner";
                      return (
                        <div
                          key={m.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "12px",
                            flexWrap: "wrap",
                            padding: "12px 14px",
                            borderRadius: "10px",
                            background: "var(--orp-panel-soft)",
                            border: "1px solid var(--orp-divider)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                            <div
                              style={{
                                width: "36px",
                                height: "36px",
                                borderRadius: "50%",
                                background: roleColor,
                                color: "#FFFFFF",
                                display: "grid",
                                placeItems: "center",
                                fontWeight: 700,
                                fontSize: "14px",
                              }}
                            >
                              {(m.user.name || "U").charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  flexWrap: "wrap",
                                }}
                              >
                                <span
                                  style={{
                                    fontWeight: 700,
                                    fontSize: "13.5px",
                                    color: "var(--orp-text)",
                                  }}
                                >
                                  {m.user.name}
                                </span>
                                <span
                                  style={{
                                    fontSize: "10.5px",
                                    fontWeight: 700,
                                    padding: "2px 7px",
                                    borderRadius: "999px",
                                    background: "var(--orp-input)",
                                    color: "var(--orp-muted)",
                                  }}
                                >
                                  {tRole}
                                </span>
                                <span
                                  style={{
                                    fontSize: "10.5px",
                                    fontWeight: 600,
                                    padding: "2px 7px",
                                    borderRadius: "999px",
                                    background: isOwnerAccount
                                      ? "rgba(37,99,235,0.12)"
                                      : "rgba(13,148,136,0.12)",
                                    color: isOwnerAccount ? "#2563EB" : "#0D9488",
                                  }}
                                >
                                  {isOwnerAccount ? "Universal Account" : "Tenant-Scoped Member"}
                                </span>
                              </div>
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: "var(--orp-muted)",
                                  marginTop: "2px",
                                }}
                              >
                                {m.user.email} &bull; Assigned {m.assignedAt}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <select
                              className="form-input"
                              value={m.officeRole}
                              style={{ fontSize: "12px", height: "32px" }}
                              onChange={(e) => {
                                const nextRole = e.target.value;
                                mutate((s) => s.updateOfficeStaffRole(officeId, m.userId, nextRole));
                                showToast(`Moved member to ${nextRole}`, "success");
                              }}
                            >
                              {roles.map((r) => (
                                <option key={r.id} value={r.name}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{
                                height: "32px",
                                fontSize: "12px",
                                color: "var(--orp-danger)",
                                border: "1px solid rgba(218,55,60,0.3)",
                              }}
                              onClick={() => {
                                mutate((s) => s.removeOfficeStaff(officeId, m.userId));
                                showToast(`Revoked office assignment for ${m.user.name}`, "info");
                              }}
                            >
                              Revoke
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <RoleDisplaySettingsPanel
                key={activeRole.id}
                role={activeRole}
                tenantId={effectiveTenantId}
              />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
