"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { officeKeys, useClearRenamedOfficeFields } from "@/api";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import {
  sanitizeFieldKey,
  type OfficeFieldConfig,
  type OfficeFieldType,
  type OfficePageConfig,
  type OfficePageId,
} from "@/lib/office-sections-config";
import { routes } from "@/lib/routes";

interface OfficeSectionConfigViewProps {
  officeId: string;
  pageId: OfficePageId;
}

const ACTION_META: Record<string, { label: string; hint: string }> = {
  add: { label: "Allow Add / Create", hint: "Show the primary Add button and creation modal." },
  view: { label: "Allow View Details", hint: "Show the eye button and clickable detail view." },
  edit: { label: "Allow Edit", hint: "Show edit controls for existing records." },
  delete: { label: "Allow Delete / Remove", hint: "Allow deleting or removing records." },
  archive: { label: "Allow Archive", hint: "Show Archive action in product row menus." },
  restore: { label: "Allow Restore", hint: "Allow restoring archived products." },
  deletePermanent: {
    label: "Allow Permanent Delete",
    hint: "Allow permanently deleting archived products.",
  },
  toggleStatus: {
    label: "Allow Activate / Deactivate",
    hint: "Allow toggling supplier status directly from the table.",
  },
  addStock: { label: "Allow Stock In", hint: "Show Add Stock action buttons." },
  reduceStock: { label: "Allow Stock Out", hint: "Show Reduce Stock action buttons." },
  viewHistory: { label: "Allow Product History Modal", hint: "Show per-product stock history." },
  showStockTab: { label: "Show Stock Tab", hint: "Display the live stock levels tab." },
  showHistoryTab: { label: "Show Stock History Tab", hint: "Display the movement audit tab." },
  showArchivedTab: { label: "Show Archived Toggle", hint: "Allow switching to archived products." },
  showSearch: { label: "Show Search Input", hint: "Display the search bar in the toolbar." },
  showFilters: { label: "Show Filter & Sort Controls", hint: "Display category/status/sort filters." },
  showStatusFilter: { label: "Show Status Filter", hint: "Display order status filter in toolbar." },
  showLayoutToggle: { label: "Show List / Grid Toggle", hint: "Allow switching between list and grid." },
  updateStatus: { label: "Allow Order Status Update", hint: "Allow changing order status inline." },
  showDateRangeFilter: {
    label: "Show Sales Date Range",
    hint: "Allow switching between 7, 30, and 90 days.",
  },
  showViewAllLinks: {
    label: "Show Panel Quick Links",
    hint: "Show View All / Inventory / View history buttons.",
  },
  editRole: { label: "Allow Role & Status Edit", hint: "Allow changing staff roles in Office." },
  remove: { label: "Allow Staff Removal", hint: "Allow removing staff from this office." },
};

const LIST_META: Record<string, { title: string; hint: string; itemPlaceholder: string }> = {
  categories: {
    title: "Product Categories",
    hint: "Options shown in Product forms and Products / Inventory category filters.",
    itemPlaceholder: "e.g. Electronics",
  },
  addReasons: {
    title: "Stock In Reasons",
    hint: "Options shown when adding stock in Inventory.",
    itemPlaceholder: "e.g. Warehouse Transfer",
  },
  reduceReasons: {
    title: "Stock Out Reasons",
    hint: "Options shown when reducing stock in Inventory.",
    itemPlaceholder: "e.g. Quality Rejection",
  },
  orderStatuses: {
    title: "Order Status Options",
    hint: "Fulfillment statuses available on Orders.",
    itemPlaceholder: "e.g. Ready for Pickup",
  },
  paymentStatuses: {
    title: "Payment Status Options",
    hint: "Payment statuses available when creating or editing Orders.",
    itemPlaceholder: "e.g. Partially Paid",
  },
  shippingMethods: {
    title: "Shipping Methods",
    hint: "Delivery methods available when creating or editing Orders.",
    itemPlaceholder: "e.g. Same-Day Courier",
  },
  statuses: {
    title: "Status Options",
    hint: "Available status values for records on this page.",
    itemPlaceholder: "e.g. On Hold",
  },
  roles: {
    title: "Office Staff Roles",
    hint: "Role choices available when assigning or editing branch staff.",
    itemPlaceholder: "e.g. Shift Coordinator",
  },
};

const OFFICE_TARGET_VIEW: Record<OfficePageId, string> = {
  dashboard: "dashboard",
  customers: "clients",
  products: "products",
  inventory: "inventory",
  suppliers: "suppliers",
  orders: "orders",
  staffs: "staffs",
  files: "files",
  financials: "financials",
};

const FIELD_TYPES: Array<{ value: OfficeFieldType; label: string }> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone" },
  { value: "url", label: "URL" },
  { value: "date", label: "Date" },
  { value: "textarea", label: "Long Text" },
  { value: "select", label: "Dropdown Select" },
  { value: "checkbox", label: "Checkbox (Yes/No)" },
];

export function OfficeSectionConfigView({
  officeId,
  pageId,
}: OfficeSectionConfigViewProps) {
  const { store, version, mutate } = useQrewStore();
  const queryClient = useQueryClient();
  const clearRenamedOfficeFields = useClearRenamedOfficeFields(officeId);
  const { showToast, confirmDialog, openModal, closeModal } = useUiFeedback();

  const office = store.getOfficeById(officeId);
  const { tenantSlug, officeSlug } = store.getOfficeRouteSlugs(officeId);
  const savedPage = store.getOfficeWorkspaceConfig(officeId, version).pages[pageId];

  const [draftPage, setDraftPage] = useState<OfficePageConfig>(() =>
    structuredClone(savedPage)
  );
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldKey, setNewFieldKey] = useState("");
  const [newFieldType, setNewFieldType] = useState<OfficeFieldType>("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState("");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldTable, setNewFieldTable] = useState(true);
  const [newFieldForm, setNewFieldForm] = useState(true);
  const [newFieldDetails, setNewFieldDetails] = useState(true);

  const [listDrafts, setListDrafts] = useState<Record<string, string>>({});

  const page = draftPage;
  const hasUnsavedChanges = JSON.stringify(draftPage) !== JSON.stringify(savedPage);
  const renamedFields = page.fields
    .map((field) => {
      const prev = savedPage.fields.find((s) => s.key === field.key);
      if (!prev) return null;
      const oldLabel = prev.label.trim();
      const newLabel = field.label.trim();
      if (oldLabel !== newLabel) {
        return { key: field.key, oldLabel, newLabel };
      }
      return null;
    })
    .filter((item): item is { key: string; oldLabel: string; newLabel: string } => item !== null);

  if (!office || !page) {
    return (
      <div className="empty-state">
        <div className="empty-title">Configuration Not Found</div>
        <div className="empty-desc">Select an office from the sidebar to continue.</div>
      </div>
    );
  }

  const updatePage = (
    updater: Partial<OfficePageConfig> | ((current: OfficePageConfig) => OfficePageConfig)
  ) => {
    setDraftPage((current) =>
      typeof updater === "function"
        ? updater(structuredClone(current))
        : {
            ...current,
            ...updater,
            actions: updater.actions ? { ...current.actions, ...updater.actions } : current.actions,
            lists: updater.lists ? { ...current.lists, ...updater.lists } : current.lists,
          }
    );
  };

  const handleDiscardFieldRenames = () => {
    setDraftPage((current) => ({
      ...current,
      fields: current.fields.map((field) => {
        const prev = savedPage.fields.find((s) => s.key === field.key);
        return prev ? { ...field, label: prev.label } : field;
      }),
    }));
    showToast("Field name changes discarded.", "info");
  };

  const handleSave = () => {
    if (renamedFields.length > 0) {
      const renamedKeys = renamedFields.map((r) => r.key);
      openModal({
        title: "Warning: Changing Field Name Will Delete Data",
        body: (
          <div className="oc-rename-modal-body">
            <div className="oc-field-rename-warning" role="alert">
              <span className="oc-warning-icon" aria-hidden="true">
                <QrewIcon name="alert" />
              </span>
              <div>
                <strong>Previous data for renamed fields will be deleted</strong>
                <p>
                  Renaming a field makes existing table records inconsistent. If you continue,
                  stored values for the renamed field(s) below will be permanently cleared in{" "}
                  <strong>{office.name}</strong>.
                </p>
              </div>
            </div>
            <ul className="oc-rename-diff-list">
              {renamedFields.map((r) => (
                <li key={r.key}>
                  <span className="id-badge">{r.key}</span>
                  <span>
                    &ldquo;{r.oldLabel}&rdquo; → <strong>&ldquo;{r.newLabel || "(empty)"}&rdquo;</strong>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ),
        footer: (
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                closeModal();
                handleDiscardFieldRenames();
              }}
            >
              Discard
            </button>
            <button
              type="button"
              className="btn btn-danger"
              id="oc-confirm-rename-anyway"
              onClick={() => {
                closeModal();
                mutate((s) => s.saveOfficePageConfig(officeId, pageId, draftPage));
                void queryClient.invalidateQueries({ queryKey: officeKeys.config.detail(officeId) });
                if (
                  pageId === "files" ||
                  pageId === "customers" ||
                  pageId === "staffs" ||
                  pageId === "products" ||
                  pageId === "suppliers" ||
                  pageId === "orders"
                ) {
                  clearRenamedOfficeFields.mutate({ pageId, fieldKeys: renamedKeys });
                }
                showToast(
                  `Updated ${renamedFields.length} field name(s) and cleared previous field data.`,
                  "warning"
                );
              }}
            >
              Change Field Name Anyway
            </button>
          </>
        ),
      });
      return;
    }

    confirmDialog({
      title: `Save ${page.sidebarLabel} Config`,
      message: `Apply your configuration changes to "${page.title}" in ${office.name}?`,
      confirmText: "Save Changes",
      confirmClass: "btn-primary",
      showDoNotAskAgain: false,
      onConfirm: () => {
        mutate((s) => s.saveOfficePageConfig(officeId, pageId, draftPage));
        void queryClient.invalidateQueries({ queryKey: officeKeys.config.detail(officeId) });
        showToast(`${page.sidebarLabel} configuration saved.`, "success");
      },
    });
  };

  const handleDiscard = () => {
    setDraftPage(structuredClone(savedPage));
    showToast("Unsaved changes discarded.", "info");
  };

  const handleFieldPatch = (index: number, patch: Partial<OfficeFieldConfig>) => {
    updatePage((current) => {
      const nextFields = current.fields.map((field, idx) =>
        idx === index ? { ...field, ...patch } : field
      );
      return { ...current, fields: nextFields };
    });
  };

  const handleMoveField = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= page.fields.length) return;
    updatePage((current) => {
      const next = [...current.fields];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...current, fields: next };
    });
  };

  const handleRemoveField = (index: number) => {
    const field = page.fields[index];
    if (!field || field.isSystem) return;
    updatePage((current) => ({
      ...current,
      fields: current.fields.filter((_, idx) => idx !== index),
    }));
    showToast(`Removed field "${field.label}".`, "success");
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newFieldLabel.trim();
    if (!label) {
      showToast("Enter a field label first.", "warning");
      return;
    }
    const baseKey = sanitizeFieldKey(newFieldKey || label, "custom_field");
    let uniqueKey = baseKey;
    let suffix = 2;
    const existingKeys = new Set(page.fields.map((f) => f.key));
    while (existingKeys.has(uniqueKey)) {
      uniqueKey = `${baseKey}_${suffix++}`;
    }

    const parsedOptions =
      newFieldType === "select"
        ? newFieldOptions
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;

    if (newFieldType === "select" && (!parsedOptions || parsedOptions.length === 0)) {
      showToast("Enter at least one comma-separated option for a Dropdown field.", "warning");
      return;
    }

    const created: OfficeFieldConfig = {
      key: uniqueKey,
      label,
      type: newFieldType,
      placeholder: newFieldPlaceholder.trim() || undefined,
      options: parsedOptions,
      required: newFieldRequired,
      showInTable: newFieldTable,
      showInForm: newFieldForm,
      showInDetails: newFieldDetails,
      isSystem: false,
    };

    updatePage((current) => ({
      ...current,
      fields: [...current.fields, created],
    }));

    setNewFieldLabel("");
    setNewFieldKey("");
    setNewFieldType("text");
    setNewFieldOptions("");
    setNewFieldPlaceholder("");
    setNewFieldRequired(false);
    setNewFieldTable(true);
    setNewFieldForm(true);
    setNewFieldDetails(true);
    showToast(`Added custom field "${label}" to ${page.title}.`, "success");
  };

  const handleListItemUpdate = (listKey: string, itemIdx: number, nextValue: string) => {
    updatePage((current) => {
      const items = [...(current.lists[listKey] || [])];
      items[itemIdx] = nextValue;
      return {
        ...current,
        lists: { ...current.lists, [listKey]: items },
      };
    });
  };

  const handleListItemRemove = (listKey: string, itemIdx: number) => {
    const items = page.lists[listKey] || [];
    if (items.length <= 1) {
      showToast("At least one option must remain in this list.", "warning");
      return;
    }
    const removed = items[itemIdx];
    updatePage((current) => ({
      ...current,
      lists: {
        ...current.lists,
        [listKey]: (current.lists[listKey] || []).filter((_, idx) => idx !== itemIdx),
      },
    }));
    showToast(`Removed "${removed}".`, "info");
  };

  const handleListItemAdd = (listKey: string) => {
    const value = (listDrafts[listKey] || "").trim();
    if (!value) {
      showToast("Enter an option name to add.", "warning");
      return;
    }
    const existing = page.lists[listKey] || [];
    if (existing.some((item) => item.toLowerCase() === value.toLowerCase())) {
      showToast(`"${value}" already exists.`, "warning");
      return;
    }
    updatePage((current) => ({
      ...current,
      lists: {
        ...current.lists,
        [listKey]: [...(current.lists[listKey] || []), value],
      },
    }));
    setListDrafts((prev) => ({ ...prev, [listKey]: "" }));
    showToast(`Added "${value}".`, "success");
  };

  const handleResetPage = () => {
    confirmDialog({
      title: `Reset ${page.sidebarLabel} Config`,
      message: `Restore default titles, fields, actions, and options for "${page.title}" in ${office.name}?`,
      confirmText: "Reset Page",
      confirmClass: "btn-danger",
      showDoNotAskAgain: false,
      onConfirm: () => {
        const nextWs = mutate((s) => s.resetOfficeWorkspaceConfig(officeId, pageId));
        setDraftPage(structuredClone(nextWs.pages[pageId]));
        showToast(`${page.sidebarLabel} configuration reset to defaults.`, "success");
      },
    });
  };

  const actionKeys = Object.keys(page.actions || {});
  const listKeys = Object.keys(page.lists || {});

  return (
    <div className="oc-section-page">
      <header className="page-header oc-section-header">
        <div className="page-title-group">
          <div className="oc-breadcrumb-row">
            <Link
              href={routes.officeConfig(tenantSlug, officeSlug, "overview")}
              className="oc-breadcrumb-link"
            >
              Office Config
            </Link>
            <span className="oc-muted-dot">/</span>
            <span>{page.sidebarLabel} Config</span>
          </div>
          <h1 className="page-title">
            {page.sidebarLabel} Config{" "}
            {hasUnsavedChanges ? <span className="oc-unsaved-badge">Unsaved</span> : null}
          </h1>
          <p className="oc-section-subtitle">
            Edit settings below and click <strong>Save Changes</strong> to apply them to{" "}
            <strong>{page.title}</strong> in <strong>{office.name}</strong>.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={handleResetPage}>
            <QrewIcon name="refresh" /> Reset Page
          </button>
          {hasUnsavedChanges ? (
            <button type="button" className="btn btn-secondary" onClick={handleDiscard}>
              Discard
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-primary"
            disabled={!hasUnsavedChanges}
            onClick={handleSave}
          >
            <QrewIcon name="check" /> Save Changes
          </button>
          <Link
            href={routes.office(tenantSlug, officeSlug, OFFICE_TARGET_VIEW[pageId])}
            className="btn btn-secondary"
          >
            Open {savedPage.sidebarLabel} in Office <QrewIcon name="arrowRight" />
          </Link>
        </div>
      </header>

      {/* 1. Identity, Titles & Visibility */}
      <section className="oc-card">
        <div className="oc-card-head">
          <div>
            <h2>Page Title, Labels &amp; Visibility</h2>
            <p>
              Rename how this page appears in the Office sidebar, page heading, buttons, and empty states.
            </p>
          </div>
          <label className="oc-switch">
            <input
              type="checkbox"
              checked={page.enabled}
              onChange={(e) => {
                const enabled = e.target.checked;
                updatePage({ enabled });
              }}
            />
            <span>{page.enabled ? "Enabled in Office" : "Hidden in Office"}</span>
          </label>
        </div>

        <div className="oc-field-row-3">
          <div className="form-group">
            <label className="form-label" htmlFor="oc-sidebar-label">
              Sidebar Link Label
            </label>
            <input
              id="oc-sidebar-label"
              className="form-input"
              value={page.sidebarLabel}
              placeholder="e.g. Clients"
              onChange={(e) => updatePage({ sidebarLabel: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="oc-page-title">
              Office Page Title (H1)
            </label>
            <input
              id="oc-page-title"
              className="form-input"
              value={page.title}
              placeholder="e.g. Clients"
              onChange={(e) => updatePage({ title: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="oc-page-desc">
              Page Subtitle / Description
            </label>
            <input
              id="oc-page-desc"
              className="form-input"
              value={page.description}
              onChange={(e) => updatePage({ description: e.target.value })}
            />
          </div>
        </div>

        {pageId !== "dashboard" ? (
          <div className="oc-field-row-3" style={{ marginTop: "14px" }}>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-singular-name">
                Singular Entity Label
              </label>
              <input
                id="oc-singular-name"
                className="form-input"
                value={page.singularName}
                placeholder="e.g. Client"
                onChange={(e) => updatePage({ singularName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-plural-name">
                Plural Entity Label
              </label>
              <input
                id="oc-plural-name"
                className="form-input"
                value={page.pluralName}
                placeholder="e.g. Clients"
                onChange={(e) => updatePage({ pluralName: e.target.value })}
              />
            </div>
            {(pageId === "products" || pageId === "inventory") ? (
              <div className="form-group">
                <label className="form-label" htmlFor="oc-default-layout">
                  Default View Layout
                </label>
                <select
                  id="oc-default-layout"
                  className="form-select"
                  value={page.defaultLayout || "list"}
                  onChange={(e) =>
                    updatePage({ defaultLayout: e.target.value as "list" | "grid" })
                  }
                >
                  <option value="list">List (Table)</option>
                  <option value="grid">Grid (Cards)</option>
                </select>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="oc-field-row-3" style={{ marginTop: "14px" }}>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-dashboard-range">
                Default Sales Chart Range
              </label>
              <select
                id="oc-dashboard-range"
                className="form-select"
                value={page.defaultRangeDays || 30}
                onChange={(e) =>
                  updatePage({ defaultRangeDays: Number(e.target.value) as 7 | 30 | 90 })
                }
              >
                <option value={7}>Last 7 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={90}>Last 90 Days</option>
              </select>
            </div>
          </div>
        )}

        {pageId === "products" ? (
          <div className="oc-field-row-3" style={{ marginTop: "14px" }}>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-products-pagesize">
                Products Per Page
              </label>
              <input
                id="oc-products-pagesize"
                type="number"
                min={2}
                max={100}
                className="form-input"
                value={page.pageSize || 10}
                onChange={(e) =>
                  updatePage({ pageSize: Math.max(2, Number(e.target.value) || 10) })
                }
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* 2. Widgets / KPI Cards & Panels */}
      {page.widgets.length > 0 ? (
        <section className="oc-card">
          <div className="oc-card-head">
            <div>
              <h2>Summary Cards &amp; Page Panels</h2>
              <p>Rename or show/hide KPI cards and dashboard sections.</p>
            </div>
          </div>
          <div className="oc-widget-list">
            {page.widgets.map((widget, idx) => (
              <div key={widget.id} className="oc-widget-row">
                <label className="oc-switch">
                  <input
                    type="checkbox"
                    checked={widget.enabled}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      updatePage((current) => ({
                        ...current,
                        widgets: current.widgets.map((w, i) =>
                          i === idx ? { ...w, enabled } : w
                        ),
                      }));
                    }}
                  />
                  <span>{widget.enabled ? "Shown" : "Hidden"}</span>
                </label>
                <input
                  className="form-input"
                  aria-label={`Widget label for ${widget.id}`}
                  value={widget.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    updatePage((current) => ({
                      ...current,
                      widgets: current.widgets.map((w, i) => (i === idx ? { ...w, label } : w)),
                    }));
                  }}
                />
                {widget.description !== undefined ? (
                  <input
                    className="form-input"
                    aria-label={`Widget description for ${widget.id}`}
                    value={widget.description}
                    placeholder="Description"
                    onChange={(e) => {
                      const description = e.target.value;
                      updatePage((current) => ({
                        ...current,
                        widgets: current.widgets.map((w, i) =>
                          i === idx ? { ...w, description } : w
                        ),
                      }));
                    }}
                  />
                ) : (
                  <span className="oc-widget-key font-mono">{widget.id}</span>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 3. Action & Toolbar Controls */}
      {actionKeys.length > 0 ? (
        <section className="oc-card">
          <div className="oc-card-head">
            <div>
              <h2>Actions &amp; Feature Controls</h2>
              <p>Turn individual buttons, toolbars, and capabilities on or off in Office.</p>
            </div>
          </div>
          <div className="oc-actions-grid">
            {actionKeys.map((key) => {
              const meta = ACTION_META[key] || { label: key, hint: "Toggle feature in Office." };
              const checked = Boolean(page.actions[key]);
              return (
                <label key={key} className="oc-action-toggle-card">
                  <div className="oc-action-toggle-copy">
                    <strong>{meta.label}</strong>
                    <span>{meta.hint}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      updatePage({
                        actions: {
                          ...page.actions,
                          [key]: e.target.checked,
                        },
                      })
                    }
                  />
                </label>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 4. Fields & Table Columns Builder */}
      {pageId !== "dashboard" ? (
        <section className="oc-card">
          <div className="oc-card-head">
            <div>
              <h2>Fields, Columns &amp; Custom Attributes</h2>
              <p>
                Rename any column/input label, toggle visibility in tables, forms, and detail views, reorder fields, or add new custom fields.
              </p>
            </div>
          </div>

          {renamedFields.length > 0 ? (
            <div className="oc-field-rename-warning" role="alert" style={{ marginBottom: "14px" }}>
              <span className="oc-warning-icon" aria-hidden="true">
                <QrewIcon name="alert" />
              </span>
              <div className="oc-warning-content">
                <strong>
                  Notice: Changing field name(s) will delete previous data for those fields
                </strong>
                <p>
                  Renamed:{" "}
                  {renamedFields
                    .map((r) => `"${r.oldLabel}" → "${r.newLabel || "(empty)"}"`)
                    .join(", ")}
                  . Existing table values for these field(s) will be cleared on save to keep data consistent.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDiscardFieldRenames}
              >
                Discard
              </button>
            </div>
          ) : null}

          <div className="table-wrapper">
            <table className="data-table oc-fields-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Field Label</th>
                  <th>Key &amp; Type</th>
                  <th>Placeholder</th>
                  <th>Table</th>
                  <th>Form</th>
                  <th>Details</th>
                  <th>Required</th>
                  <th>Remove</th>
                </tr>
              </thead>
              <tbody>
                {page.fields.map((field, idx) => (
                  <tr key={field.key}>
                    <td>
                      <div className="oc-order-btns">
                        <button
                          type="button"
                          className="action-icon-btn"
                          title="Move up"
                          disabled={idx === 0}
                          onClick={() => handleMoveField(idx, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="action-icon-btn"
                          title="Move down"
                          disabled={idx === page.fields.length - 1}
                          onClick={() => handleMoveField(idx, 1)}
                        >
                          ↓
                        </button>
                      </div>
                    </td>
                    <td>
                      <input
                        className="form-input oc-compact-input"
                        aria-label={`Label for ${field.key}`}
                        value={field.label}
                        onChange={(e) => handleFieldPatch(idx, { label: e.target.value })}
                      />
                    </td>
                    <td>
                      <div className="oc-field-key-cell">
                        <span className="id-badge">{field.key}</span>
                        <span className="oc-type-pill">
                          {field.type}
                          {field.isSystem ? " · core" : " · custom"}
                        </span>
                      </div>
                      {!field.isSystem && field.type === "select" ? (
                        <input
                          className="form-input oc-compact-input"
                          style={{ marginTop: "6px" }}
                          aria-label={`Options for ${field.key}`}
                          value={(field.options || []).join(", ")}
                          placeholder="Comma-separated options"
                          onChange={(e) =>
                            handleFieldPatch(idx, {
                              options: e.target.value
                                .split(",")
                                .map((o) => o.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                      ) : null}
                    </td>
                    <td>
                      <input
                        className="form-input oc-compact-input"
                        aria-label={`Placeholder for ${field.key}`}
                        value={field.placeholder || ""}
                        placeholder="Optional hint"
                        onChange={(e) => handleFieldPatch(idx, { placeholder: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Show ${field.label} in table`}
                        checked={field.showInTable}
                        onChange={(e) =>
                          handleFieldPatch(idx, { showInTable: e.target.checked })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Show ${field.label} in form`}
                        checked={field.showInForm}
                        onChange={(e) =>
                          handleFieldPatch(idx, { showInForm: e.target.checked })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Show ${field.label} in details`}
                        checked={field.showInDetails}
                        onChange={(e) =>
                          handleFieldPatch(idx, { showInDetails: e.target.checked })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Require ${field.label}`}
                        checked={field.required}
                        onChange={(e) =>
                          handleFieldPatch(idx, { required: e.target.checked })
                        }
                      />
                    </td>
                    <td>
                      {field.isSystem ? (
                        <span className="oc-core-tag">Core</span>
                      ) : (
                        <button
                          type="button"
                          className="action-icon-btn danger"
                          title={`Delete ${field.label}`}
                          onClick={() => handleRemoveField(idx)}
                        >
                          <QrewIcon name="trash" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <form className="oc-add-field-panel" onSubmit={handleAddField}>
            <h3>Add Custom Field</h3>
            <div className="oc-add-field-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="oc-new-field-label">
                  Field Label *
                </label>
                <input
                  id="oc-new-field-label"
                  className="form-input"
                  placeholder="e.g. Loyalty Tier"
                  value={newFieldLabel}
                  onChange={(e) => {
                    setNewFieldLabel(e.target.value);
                    if (!newFieldKey) {
                      setNewFieldKey("");
                    }
                  }}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="oc-new-field-key">
                  Field Key (auto if empty)
                </label>
                <input
                  id="oc-new-field-key"
                  className="form-input font-mono"
                  placeholder={sanitizeFieldKey(newFieldLabel || "custom_field")}
                  value={newFieldKey}
                  onChange={(e) => setNewFieldKey(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="oc-new-field-type">
                  Input Type
                </label>
                <select
                  id="oc-new-field-type"
                  className="form-select"
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value as OfficeFieldType)}
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="oc-new-field-placeholder">
                  Placeholder
                </label>
                <input
                  id="oc-new-field-placeholder"
                  className="form-input"
                  placeholder="Optional placeholder"
                  value={newFieldPlaceholder}
                  onChange={(e) => setNewFieldPlaceholder(e.target.value)}
                />
              </div>
            </div>

            {newFieldType === "select" ? (
              <div className="form-group" style={{ marginTop: "10px" }}>
                <label className="form-label" htmlFor="oc-new-field-options">
                  Dropdown Options (comma-separated) *
                </label>
                <input
                  id="oc-new-field-options"
                  className="form-input"
                  placeholder="e.g. Bronze, Silver, Gold"
                  value={newFieldOptions}
                  onChange={(e) => setNewFieldOptions(e.target.value)}
                />
              </div>
            ) : null}

            <div className="oc-add-field-footer">
              <div className="oc-checkbox-row">
                <label className="oc-inline-check">
                  <input
                    type="checkbox"
                    checked={newFieldTable}
                    onChange={(e) => setNewFieldTable(e.target.checked)}
                  />
                  <span>Show in Table</span>
                </label>
                <label className="oc-inline-check">
                  <input
                    type="checkbox"
                    checked={newFieldForm}
                    onChange={(e) => setNewFieldForm(e.target.checked)}
                  />
                  <span>Show in Form</span>
                </label>
                <label className="oc-inline-check">
                  <input
                    type="checkbox"
                    checked={newFieldDetails}
                    onChange={(e) => setNewFieldDetails(e.target.checked)}
                  />
                  <span>Show in Details</span>
                </label>
                <label className="oc-inline-check">
                  <input
                    type="checkbox"
                    checked={newFieldRequired}
                    onChange={(e) => setNewFieldRequired(e.target.checked)}
                  />
                  <span>Required</span>
                </label>
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                <QrewIcon name="plus" /> Add Field
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* 5. Editable Options & Lists */}
      {listKeys.length > 0 ? (
        <section className="oc-card">
          <div className="oc-card-head">
            <div>
              <h2>Dropdowns, Statuses &amp; Options</h2>
              <p>Add, rename, or remove selectable options used across {page.title}.</p>
            </div>
          </div>
          <div className="oc-lists-grid">
            {listKeys.map((listKey) => {
              const meta = LIST_META[listKey] || {
                title: listKey,
                hint: "Manage selectable options.",
                itemPlaceholder: "New option",
              };
              const items = page.lists[listKey] || [];
              return (
                <div key={listKey} className="oc-list-card">
                  <div className="oc-list-card-head">
                    <h3>{meta.title}</h3>
                    <p>{meta.hint}</p>
                  </div>
                  <div className="oc-list-items">
                    {items.map((item, idx) => (
                      <div key={`${listKey}_${idx}`} className="oc-list-item-row">
                        <input
                          className="form-input oc-compact-input"
                          aria-label={`${meta.title} option ${idx + 1}`}
                          value={item}
                          onChange={(e) => handleListItemUpdate(listKey, idx, e.target.value)}
                        />
                        <button
                          type="button"
                          className="action-icon-btn danger"
                          title={`Remove ${item}`}
                          onClick={() => handleListItemRemove(listKey, idx)}
                        >
                          <QrewIcon name="trash" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="oc-list-add-row">
                    <input
                      className="form-input oc-compact-input"
                      placeholder={meta.itemPlaceholder}
                      value={listDrafts[listKey] || ""}
                      onChange={(e) =>
                        setListDrafts((prev) => ({ ...prev, [listKey]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleListItemAdd(listKey);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleListItemAdd(listKey)}
                    >
                      <QrewIcon name="plus" /> Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
