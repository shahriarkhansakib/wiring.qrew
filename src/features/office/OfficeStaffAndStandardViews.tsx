"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { EmptyState, RoleBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import type { OfficeFieldConfig, OfficePageId } from "@/lib/office-sections-config";
import type { CustomFieldValues } from "./ecommerce-data";
import { CustomFieldsFormInputs, formatCustomFieldValue } from "./DynamicFields";
import { StatusPill } from "./EcommerceShared";
import { SEED_IDS } from "@/lib/seed-ids";

const STAFF_META_KEY = "qrew_office_staff_meta_v2";
const STANDARD_RECORDS_KEY = "qrew_office_standard_records_v2";

interface StaffExtraMeta {
  status?: string;
  customFields?: CustomFieldValues;
}

interface StandardRecord {
  id: string;
  officeId: string;
  pageId: "files" | "financials";
  values: Record<string, string | number | boolean>;
}

const DEFAULT_STANDARD_RECORDS: StandardRecord[] = [
  {
    id: "STD-FIL-01",
    officeId: SEED_IDS.office.mongla,
    pageId: "files",
    values: {
      fileCode: "MGL-2026-014",
      title: "MV Meghna Star Cargo Manifest",
      clientName: "Bengal Maritime Ltd",
      billingTerms: "Net 30",
      status: "Active",
    },
  },
  {
    id: "STD-FIN-01",
    officeId: SEED_IDS.office.mongla,
    pageId: "financials",
    values: {
      reference: "EXP-2026-101",
      category: "Port Charges",
      amount: 18500,
      date: "2026-11-22",
      status: "Approved",
    },
  },
];

function createLocalJsonStore<T>(storageKey: string, fallback: T) {
  let state = fallback;
  let hydrated = false;
  const listeners = new Set<() => void>();

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getServerSnapshot: (): T => fallback,
    getSnapshot: (): T => {
      if (typeof window !== "undefined" && !hydrated) {
        hydrated = true;
        try {
          const raw = window.localStorage.getItem(storageKey);
          if (raw) state = JSON.parse(raw) as T;
        } catch {}
      }
      return state;
    },
    set: (updater: (prev: T) => T) => {
      const next = updater(structuredClone(state));
      state = next;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {}
      }
      listeners.forEach((l) => l());
    },
  };
}

const staffMetaStore = createLocalJsonStore<Record<string, StaffExtraMeta>>(STAFF_META_KEY, {});
const standardRecordsStore = createLocalJsonStore<StandardRecord[]>(
  STANDARD_RECORDS_KEY,
  DEFAULT_STANDARD_RECORDS
);

export function clearRenamedStandardOrStaffFieldData(
  officeId: string,
  pageId: OfficePageId,
  fieldKeys: string[]
): void {
  if (fieldKeys.length === 0) return;
  if (pageId === "staffs") {
    staffMetaStore.set((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((entryKey) => {
        if (!entryKey.startsWith(`${officeId}:`)) return;
        const entry = next[entryKey];
        if (entry?.customFields) {
          const updatedCustom = { ...entry.customFields };
          fieldKeys.forEach((k) => {
            delete updatedCustom[k];
          });
          next[entryKey] = { ...entry, customFields: updatedCustom };
        }
      });
      return next;
    });
    return;
  }

  if (pageId === "files" || pageId === "financials") {
    standardRecordsStore.set((prev) =>
      prev.map((rec) => {
        if (rec.pageId !== pageId) return rec;
        if (rec.officeId !== officeId && rec.officeId !== SEED_IDS.office.mongla) return rec;
        const updatedValues = { ...rec.values };
        fieldKeys.forEach((k) => {
          delete updatedValues[k];
        });
        return { ...rec, values: updatedValues };
      })
    );
  }
}

function AssignStaffModalBody({
  tenantId,
  officeId,
  roles,
  statuses,
  fields,
}: {
  tenantId: string;
  officeId: string;
  roles: string[];
  statuses: string[];
  fields: OfficeFieldConfig[];
}) {
  const { store, mutate } = useQrewStore();
  const { closeModal, showToast } = useUiFeedback();

  const existingIds = new Set(store.getOfficeStaff(officeId).map((s) => s.userId));
  const candidates = store
    .getTenantMembers(tenantId)
    .filter((m) => !existingIds.has(m.userId));

  const [selectedUserId, setSelectedUserId] = useState(candidates[0]?.userId || "");
  const [role, setRole] = useState(roles[0] || "Office Staff");
  const [status, setStatus] = useState(statuses[0] || "Active");
  const [customFields, setCustomFields] = useState<CustomFieldValues>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      showToast("Select a tenant member to assign.", "warning");
      return;
    }
    try {
      mutate((s) => s.addOfficeStaff(officeId, { userId: selectedUserId, officeRole: role }));
      staffMetaStore.set((prev) => ({
        ...prev,
        [`${officeId}:${selectedUserId}`]: { status, customFields },
      }));
      showToast("Staff member assigned to office.", "success");
      closeModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not assign staff.", "danger");
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        {candidates.length === 0 ? (
          <EmptyState
            title="All tenant members already assigned"
            description="Every member in this tenant is already assigned to this office."
          />
        ) : (
          <form id="ec-assign-staff-form" className="ec-form-grid" onSubmit={handleSubmit}>
            <div className="form-group ec-form-full">
              <label className="form-label" htmlFor="ec-staff-member-select">
                Tenant Member *
              </label>
              <select
                id="ec-staff-member-select"
                className="form-select"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
              >
                {candidates.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.user.name} ({m.user.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ec-staff-role-select">
                Role
              </label>
              <select
                id="ec-staff-role-select"
                className="form-select"
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ec-staff-status-select">
                Status
              </label>
              <select
                id="ec-staff-status-select"
                className="form-select"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {statuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <CustomFieldsFormInputs
              fields={fields}
              values={customFields}
              idPrefix="assign-staff"
              onChange={(key, val) => setCustomFields((prev) => ({ ...prev, [key]: val }))}
            />
          </form>
        )}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        {candidates.length > 0 ? (
          <button type="submit" form="ec-assign-staff-form" className="btn btn-primary">
            Assign
          </button>
        ) : null}
      </div>
    </>
  );
}

function EditStaffModalBody({
  officeId,
  userId,
  staffName,
  initialRole,
  roles,
  statuses,
  fields,
}: {
  officeId: string;
  userId: string;
  staffName: string;
  initialRole: string;
  roles: string[];
  statuses: string[];
  fields: OfficeFieldConfig[];
}) {
  const { mutate } = useQrewStore();
  const { closeModal, showToast } = useUiFeedback();
  const metaMap = useSyncExternalStore(
    staffMetaStore.subscribe,
    staffMetaStore.getSnapshot,
    staffMetaStore.getServerSnapshot
  );
  const currentMeta = metaMap[`${officeId}:${userId}`];

  const [role, setRole] = useState(initialRole || roles[0] || "Office Staff");
  const [status, setStatus] = useState(currentMeta?.status || statuses[0] || "Active");
  const [customFields, setCustomFields] = useState<CustomFieldValues>(
    () => ({ ...(currentMeta?.customFields || {}) })
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutate((s) => s.updateOfficeStaffRole(officeId, userId, role));
    staffMetaStore.set((prev) => ({
      ...prev,
      [`${officeId}:${userId}`]: { status, customFields },
    }));
    showToast(`Updated ${staffName}.`, "success");
    closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-edit-staff-form" className="ec-form-grid" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-edit-staff-role">
              Office Role
            </label>
            <select
              id="ec-edit-staff-role"
              className="form-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="ec-edit-staff-status">
              Status
            </label>
            <select
              id="ec-edit-staff-status"
              className="form-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {statuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <CustomFieldsFormInputs
            fields={fields}
            values={customFields}
            idPrefix={`edit-staff-${userId}`}
            onChange={(key, val) => setCustomFields((prev) => ({ ...prev, [key]: val }))}
          />
        </form>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        <button type="submit" form="ec-edit-staff-form" className="btn btn-primary">
          Save Changes
        </button>
      </div>
    </>
  );
}

export function OfficeStaffsView({
  tenantId,
  officeId,
}: {
  tenantId: string;
  officeId: string;
}) {
  const { store, mutate } = useQrewStore();
  const { openModal, confirmDialog, showToast } = useUiFeedback();
  const metaMap = useSyncExternalStore(
    staffMetaStore.subscribe,
    staffMetaStore.getSnapshot,
    staffMetaStore.getServerSnapshot
  );

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const page = wsConfig.pages.staffs;
  const staff = store.getOfficeStaff(officeId);
  const departments = store.getDepartments(officeId);

  const rolesList = page.lists.roles?.length
    ? page.lists.roles
    : ["Office Manager", "Office Supervisor", "Office Staff"];
  const statusesList = page.lists.statuses?.length
    ? page.lists.statuses
    : ["Active", "On Leave", "Inactive"];

  const visibleFields = page.fields.filter((f) => f.showInTable);
  const activeCount = staff.filter(
    (s) => (metaMap[`${officeId}:${s.userId}`]?.status || s.status) === "Active"
  ).length;

  const q = search.trim().toLowerCase();
  const filteredStaff = staff.filter((member) => {
    const meta = metaMap[`${officeId}:${member.userId}`];
    const hay = [
      member.user.name,
      member.user.email,
      member.officeRole,
      meta?.status || member.status,
    ]
      .join(" ")
      .toLowerCase();
    if (q && !hay.includes(q)) return false;
    if (roleFilter && member.officeRole !== roleFilter) return false;
    return true;
  });

  const kpiTotal = page.widgets.find((w) => w.id === "kpi_total_staff");
  const kpiActive = page.widgets.find((w) => w.id === "kpi_active_staff");
  const kpiDepts = page.widgets.find((w) => w.id === "kpi_departments");

  const handleOpenAssign = () => {
    openModal({
      title: `Add ${page.singularName}`,
      content: (
        <AssignStaffModalBody
          tenantId={tenantId}
          officeId={officeId}
          roles={rolesList}
          statuses={statusesList}
          fields={page.fields}
        />
      ),
    });
  };

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {page.description ? <p className="ec-page-description">{page.description}</p> : null}
        </div>
        {page.actions.add !== false ? (
          <div className="page-actions">
            <button type="button" className="btn btn-primary" onClick={handleOpenAssign}>
              <QrewIcon name="plus" /> Add {page.singularName}
            </button>
          </div>
        ) : null}
      </header>

      {(kpiTotal?.enabled !== false || kpiActive?.enabled !== false || kpiDepts?.enabled !== false) ? (
        <section className="ec-summary-grid" aria-label="Staff overview">
          {kpiTotal?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiTotal?.label || `Total ${page.pluralName.toLowerCase()}`}</span>
              <strong>{staff.length}</strong>
            </article>
          ) : null}
          {kpiActive?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiActive?.label || "Active staff"}</span>
              <strong>{activeCount}</strong>
            </article>
          ) : null}
          {kpiDepts?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiDepts?.label || "Departments"}</span>
              <strong>{departments.length}</strong>
            </article>
          ) : null}
        </section>
      ) : null}

      {(page.actions.showSearch !== false || page.actions.showFilters !== false) ? (
        <div className="ec-table-toolbar">
          {page.actions.showSearch !== false ? (
            <label className="form-group">
              <span className="form-label">Search {page.pluralName.toLowerCase()}</span>
              <input
                className="form-input"
                type="search"
                placeholder="Name, email or role"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          ) : null}
          {page.actions.showFilters !== false ? (
            <label className="form-group">
              <span className="form-label">Role</span>
              <select
                className="form-select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="">All roles</option>
                {rolesList.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      <div className="table-wrapper">
        <table className="data-table" aria-label={page.title}>
          <thead>
            <tr>
              <th>SL</th>
              {visibleFields.map((field) => (
                <th key={field.key}>{field.label}</th>
              ))}
              {page.actions.editRole !== false || page.actions.remove !== false ? (
                <th>Actions</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {!filteredStaff.length ? (
              <tr>
                <td colSpan={visibleFields.length + 2}>
                  <EmptyState
                    title={`No ${page.pluralName.toLowerCase()} found`}
                    description={`Assign a ${page.singularName.toLowerCase()} or adjust your filters.`}
                  />
                </td>
              </tr>
            ) : (
              filteredStaff.map((member, index) => {
                const meta = metaMap[`${officeId}:${member.userId}`];
                const resolvedStatus = meta?.status || member.status;
                return (
                  <tr key={member.id}>
                    <td>{index + 1}</td>
                    {visibleFields.map((field) => {
                      if (field.key === "name") {
                        return (
                          <td key={field.key}>
                            <strong>{member.user.name}</strong>
                          </td>
                        );
                      }
                      if (field.key === "email") {
                        return <td key={field.key}>{member.user.email}</td>;
                      }
                      if (field.key === "officeRole") {
                        return (
                          <td key={field.key}>
                            <RoleBadge roleName={member.officeRole} level="office" />
                          </td>
                        );
                      }
                      if (field.key === "status") {
                        return (
                          <td key={field.key}>
                            <StatusPill status={resolvedStatus} />
                          </td>
                        );
                      }
                      if (field.key === "assignedAt") {
                        return <td key={field.key}>{member.assignedAt}</td>;
                      }
                      return (
                        <td key={field.key}>
                          {formatCustomFieldValue(field, meta?.customFields?.[field.key])}
                        </td>
                      );
                    })}
                    {page.actions.editRole !== false || page.actions.remove !== false ? (
                      <td>
                        <div className="table-actions">
                          {page.actions.editRole !== false ? (
                            <button
                              type="button"
                              className="action-icon-btn"
                              title={`Edit ${page.singularName}`}
                              onClick={() =>
                                openModal({
                                  title: `Edit ${member.user.name}`,
                                  content: (
                                    <EditStaffModalBody
                                      officeId={officeId}
                                      userId={member.userId}
                                      staffName={member.user.name}
                                      initialRole={member.officeRole}
                                      roles={rolesList}
                                      statuses={statusesList}
                                      fields={page.fields}
                                    />
                                  ),
                                })
                              }
                            >
                              <QrewIcon name="edit" />
                            </button>
                          ) : null}
                          {page.actions.remove !== false ? (
                            <button
                              type="button"
                              className="action-icon-btn danger"
                              title={`Remove ${page.singularName}`}
                              onClick={() =>
                                confirmDialog({
                                  title: `Remove ${page.singularName}`,
                                  message: `Remove ${member.user.name} from this office?`,
                                  confirmText: "Remove",
                                  confirmClass: "btn-danger",
                                  showDoNotAskAgain: false,
                                  onConfirm: () => {
                                    mutate((s) => s.removeOfficeStaff(officeId, member.userId));
                                    showToast(`${member.user.name} removed from office.`, "success");
                                  },
                                })
                              }
                            >
                              <QrewIcon name="trash" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function StandardRecordModalBody({
  officeId,
  pageId,
  fields,
  lists,
  singularName,
}: {
  officeId: string;
  pageId: "files" | "financials";
  fields: OfficeFieldConfig[];
  lists: Record<string, string[]>;
  singularName: string;
}) {
  const { closeModal, showToast } = useUiFeedback();
  const [values, setValues] = useState<Record<string, string | number | boolean>>({});

  const formFields = fields.filter((f) => f.showInForm);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    standardRecordsStore.set((prev) => [
      {
        id: `STD-${Date.now()}`,
        officeId,
        pageId,
        values,
      },
      ...prev,
    ]);
    showToast(`${singularName} added.`, "success");
    closeModal();
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="ec-standard-record-form" className="ec-form-grid" onSubmit={handleSubmit}>
          {formFields.map((field) => {
            const options =
              field.options && field.options.length > 0
                ? field.options
                : field.key === "status"
                  ? lists.statuses || []
                  : field.key === "category"
                    ? lists.categories || []
                    : [];

            if (field.type === "select" && options.length > 0) {
              return (
                <div key={field.key} className="form-group">
                  <label className="form-label" htmlFor={`std-${field.key}`}>
                    {field.label}
                    {field.required ? " *" : ""}
                  </label>
                  <select
                    id={`std-${field.key}`}
                    className="form-select"
                    required={field.required}
                    value={String(values[field.key] ?? "")}
                    onChange={(e) =>
                      setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                  >
                    <option value="">Select {field.label}</option>
                    {options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              );
            }

            if (field.type === "checkbox") {
              return (
                <div key={field.key} className="form-group ec-form-full">
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(values[field.key])}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [field.key]: e.target.checked }))
                      }
                    />
                    <span className="form-label" style={{ margin: 0 }}>
                      {field.label}
                    </span>
                  </label>
                </div>
              );
            }

            return (
              <div key={field.key} className="form-group">
                <label className="form-label" htmlFor={`std-${field.key}`}>
                  {field.label}
                  {field.required ? " *" : ""}
                </label>
                <input
                  id={`std-${field.key}`}
                  className="form-input"
                  type={field.type === "textarea" ? "text" : field.type}
                  required={field.required}
                  placeholder={field.placeholder || ""}
                  value={String(values[field.key] ?? "")}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [field.key]:
                        field.type === "number" && e.target.value !== ""
                          ? Number(e.target.value)
                          : e.target.value,
                    }))
                  }
                />
              </div>
            );
          })}
        </form>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={closeModal}>
          Cancel
        </button>
        <button type="submit" form="ec-standard-record-form" className="btn btn-primary">
          Add {singularName}
        </button>
      </div>
    </>
  );
}

export function OfficeStandardRecordsView({
  officeId,
  pageId,
}: {
  officeId: string;
  pageId: Extract<OfficePageId, "files" | "financials">;
}) {
  const { store } = useQrewStore();
  const { openModal, showToast } = useUiFeedback();
  const allRecords = useSyncExternalStore(
    standardRecordsStore.subscribe,
    standardRecordsStore.getSnapshot,
    standardRecordsStore.getServerSnapshot
  );
  const [search, setSearch] = useState("");

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const page = wsConfig.pages[pageId];
  const visibleFields = page.fields.filter((f) => f.showInTable);

  const records = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRecords.filter((rec) => {
      if (rec.pageId !== pageId) return false;
      if (rec.officeId !== officeId && rec.officeId !== SEED_IDS.office.mongla) return false;
      if (!q) return true;
      return Object.values(rec.values).join(" ").toLowerCase().includes(q);
    });
  }, [allRecords, officeId, pageId, search]);

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {page.description ? <p className="ec-page-description">{page.description}</p> : null}
        </div>
        {page.actions.add !== false ? (
          <div className="page-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                openModal({
                  title: `Add ${page.singularName}`,
                  content: (
                    <StandardRecordModalBody
                      officeId={officeId}
                      pageId={pageId}
                      fields={page.fields}
                      lists={page.lists}
                      singularName={page.singularName}
                    />
                  ),
                })
              }
            >
              <QrewIcon name="plus" /> Add {page.singularName}
            </button>
          </div>
        ) : null}
      </header>

      {page.actions.showSearch !== false ? (
        <div className="ec-table-toolbar">
          <label className="form-group">
            <span className="form-label">Search {page.pluralName.toLowerCase()}</span>
            <input
              className="form-input"
              type="search"
              placeholder={`Search ${page.pluralName.toLowerCase()}`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
      ) : null}

      <div className="table-wrapper">
        <table className="data-table" aria-label={page.title}>
          <thead>
            <tr>
              <th>SL</th>
              {visibleFields.map((f) => (
                <th key={f.key}>{f.label}</th>
              ))}
              {page.actions.delete ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {!records.length ? (
              <tr>
                <td colSpan={visibleFields.length + 2}>
                  <EmptyState
                    title={`No ${page.pluralName.toLowerCase()} yet`}
                    description={`Add a ${page.singularName.toLowerCase()} to get started.`}
                  />
                </td>
              </tr>
            ) : (
              records.map((rec, idx) => (
                <tr key={rec.id}>
                  <td>{idx + 1}</td>
                  {visibleFields.map((f) => (
                    <td key={f.key}>
                      {f.key === "status" ? (
                        <StatusPill status={String(rec.values[f.key] || "Active")} />
                      ) : (
                        formatCustomFieldValue(f, rec.values[f.key])
                      )}
                    </td>
                  ))}
                  {page.actions.delete ? (
                    <td>
                      <button
                        type="button"
                        className="action-icon-btn danger"
                        title={`Delete ${page.singularName}`}
                        onClick={() => {
                          standardRecordsStore.set((prev) => prev.filter((r) => r.id !== rec.id));
                          showToast(`${page.singularName} removed.`, "success");
                        }}
                      >
                        <QrewIcon name="trash" />
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
