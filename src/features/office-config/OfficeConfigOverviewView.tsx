"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import type {
  OfficeOperatingMode,
  OfficePageId,
  OfficeWorkspaceConfig,
} from "@/lib/office-sections-config";
import type { OfficeConfig } from "@/lib/types";
import { routes } from "@/lib/routes";

interface OfficeConfigOverviewViewProps {
  tenantId: string;
  officeId: string;
}

const ECOMMERCE_PAGE_LINKS: Array<{ pageId: OfficePageId; configView: string }> = [
  { pageId: "dashboard", configView: "dashboard-config" },
  { pageId: "customers", configView: "customers-config" },
  { pageId: "products", configView: "products-config" },
  { pageId: "inventory", configView: "inventory-config" },
  { pageId: "suppliers", configView: "suppliers-config" },
  { pageId: "orders", configView: "orders-config" },
  { pageId: "staffs", configView: "staffs-config" },
];

const STANDARD_PAGE_LINKS: Array<{ pageId: OfficePageId; configView: string }> = [
  { pageId: "dashboard", configView: "dashboard-config" },
  { pageId: "customers", configView: "clients-config" },
  { pageId: "files", configView: "files-config" },
  { pageId: "financials", configView: "financials-config" },
  { pageId: "staffs", configView: "staffs-config" },
];

export function OfficeConfigOverviewView({
  tenantId,
  officeId,
}: OfficeConfigOverviewViewProps) {
  const { store, version, mutate } = useQrewStore();
  const { showToast, confirmDialog } = useUiFeedback();

  const office = store.getOfficeById(officeId);
  const tenant = store.getTenantById(tenantId);
  const { tenantSlug, officeSlug } = store.getOfficeRouteSlugs(officeId);
  const savedFacilityCfg = store.getOfficeConfig(officeId, version);
  const savedWsConfig = store.getOfficeWorkspaceConfig(officeId, version);

  const [draftFacility, setDraftFacility] = useState<OfficeConfig>(() =>
    structuredClone(savedFacilityCfg)
  );
  const [draftWsConfig, setDraftWsConfig] = useState<OfficeWorkspaceConfig>(() =>
    structuredClone(savedWsConfig)
  );

  const facilityCfg = draftFacility;
  const wsConfig = draftWsConfig;
  const hasUnsavedChanges =
    JSON.stringify(draftWsConfig) !== JSON.stringify(savedWsConfig) ||
    JSON.stringify(draftFacility) !== JSON.stringify(savedFacilityCfg);

  if (!office) {
    return (
      <div className="empty-state">
        <div className="empty-title">Office Not Found</div>
        <div className="empty-desc">
          Select an office from the sidebar switcher to configure its workspace.
        </div>
      </div>
    );
  }

  const pageLinks =
    wsConfig.mode === "ecommerce" ? ECOMMERCE_PAGE_LINKS : STANDARD_PAGE_LINKS;

  const handleModeChange = (mode: OfficeOperatingMode) => {
    setDraftWsConfig((prev) => ({ ...prev, mode }));
  };

  const handleFacilityField = (patch: Partial<OfficeConfig>) => {
    setDraftFacility((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = () => {
    confirmDialog({
      title: "Save Office Overview Config",
      message: `Apply workspace mode, currency, page visibility, and facility changes to "${office.name}"?`,
      confirmText: "Save Changes",
      confirmClass: "btn-primary",
      showDoNotAskAgain: false,
      onConfirm: () => {
        mutate((s) => {
          s.saveOfficeConfig(officeId, {
            code: draftFacility.code,
            tier: draftFacility.tier,
            operatingHours: draftFacility.operatingHours,
            primaryContact: draftFacility.primaryContact,
          });
          s.saveOfficeWorkspaceConfig(officeId, draftWsConfig);
        });
        showToast("Office overview configuration saved.", "success");
      },
    });
  };

  const handleDiscard = () => {
    setDraftFacility(structuredClone(savedFacilityCfg));
    setDraftWsConfig(structuredClone(savedWsConfig));
    showToast("Unsaved changes discarded.", "info");
  };

  const handleResetAll = () => {
    confirmDialog({
      title: "Reset Office Configuration",
      message: `Reset all page titles, fields, options, and visibility settings for "${office.name}" back to defaults?`,
      confirmText: "Reset All",
      confirmClass: "btn-danger",
      showDoNotAskAgain: false,
      onConfirm: () => {
        const nextWs = mutate((s) => s.resetOfficeWorkspaceConfig(officeId));
        setDraftWsConfig(structuredClone(nextWs));
        showToast("Office configuration reset to defaults.", "success");
      },
    });
  };

  return (
    <div className="oc-section-page">
      <header className="page-header oc-section-header">
        <div className="page-title-group">
          <div className="oc-breadcrumb-row">
            <span className="tpl-branch-pill">{tenant?.name || "Tenant"}</span>
            <span className="oc-muted-dot">/</span>
            <span className="oc-branch-name">{office.name}</span>
            <StatusBadge status={office.status || "Active"} />
          </div>
          <h1 className="page-title">
            Office Configuration Overview{" "}
            {hasUnsavedChanges ? <span className="oc-unsaved-badge">Unsaved</span> : null}
          </h1>
          <p className="oc-section-subtitle">
            Edit workspace mode, currency, and facility metadata, then click <strong>Save Changes</strong> to apply.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={handleResetAll}>
            <QrewIcon name="refresh" /> Reset Defaults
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
            href={routes.office(tenantSlug, officeSlug, "dashboard")}
            className="btn btn-secondary"
          >
            Open Office Section <QrewIcon name="arrowRight" />
          </Link>
        </div>
      </header>

      <div className="oc-config-grid-2">
        <section className="oc-card">
          <div className="oc-card-head">
            <div>
              <h2>Workspace Mode &amp; Currency</h2>
              <p>Changes here immediately update the Office sidebar and formatting.</p>
            </div>
          </div>
          <div className="oc-form-stack">
            <div className="form-group">
              <label className="form-label" htmlFor="oc-office-mode">
                Office Operating Mode
              </label>
              <select
                id="oc-office-mode"
                className="form-select"
                value={wsConfig.mode}
                onChange={(e) => handleModeChange(e.target.value as OfficeOperatingMode)}
              >
                <option value="ecommerce">
                  E-Commerce (Dashboard, Customers, Products, Inventory, Suppliers, Orders, Staffs)
                </option>
                <option value="standard">
                  Standard Operations (Dashboard, Clients, Files, Financials, Staffs)
                </option>
              </select>
            </div>
            <div className="oc-field-row-2">
              <div className="form-group">
                <label className="form-label" htmlFor="oc-currency-code">
                  Currency Code
                </label>
                <input
                  id="oc-currency-code"
                  className="form-input"
                  value={wsConfig.currencyCode}
                  maxLength={8}
                  onChange={(e) =>
                    setDraftWsConfig((prev) => ({
                      ...prev,
                      currencyCode: e.target.value.toUpperCase(),
                    }))
                  }
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="oc-currency-symbol">
                  Currency Symbol
                </label>
                <input
                  id="oc-currency-symbol"
                  className="form-input"
                  value={wsConfig.currencySymbol}
                  maxLength={6}
                  onChange={(e) =>
                    setDraftWsConfig((prev) => ({
                      ...prev,
                      currencySymbol: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </section>

        <section className="oc-card">
          <div className="oc-card-head">
            <div>
              <h2>Facility Specifications</h2>
              <p>Branch metadata persisted in office configuration.</p>
            </div>
          </div>
          <div className="oc-field-row-2">
            <div className="form-group">
              <label className="form-label" htmlFor="oc-fac-code">
                Facility Code
              </label>
              <input
                id="oc-fac-code"
                className="form-input"
                value={facilityCfg.code}
                onChange={(e) => handleFacilityField({ code: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-fac-tier">
                Tier
              </label>
              <input
                id="oc-fac-tier"
                className="form-input"
                value={facilityCfg.tier}
                onChange={(e) => handleFacilityField({ tier: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-fac-hours">
                Operating Hours
              </label>
              <input
                id="oc-fac-hours"
                className="form-input"
                value={facilityCfg.operatingHours}
                onChange={(e) => handleFacilityField({ operatingHours: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="oc-fac-contact">
                Primary Contact
              </label>
              <input
                id="oc-fac-contact"
                className="form-input"
                value={facilityCfg.primaryContact}
                onChange={(e) => handleFacilityField({ primaryContact: e.target.value })}
              />
            </div>
          </div>
        </section>
      </div>

      <section className="oc-card">
        <div className="oc-card-head">
          <div>
            <h2>Configured Office Pages</h2>
            <p>
              Toggle visibility, rename titles, edit fields, or customize options for every page in{" "}
              <strong>{office.name}</strong>.
            </p>
          </div>
        </div>
        <div className="oc-pages-directory-grid">
          {pageLinks.map(({ pageId, configView }) => {
            const pageCfg = wsConfig.pages[pageId];
            const customFieldCount = pageCfg.fields.filter((f) => !f.isSystem).length;
            const visibleFieldCount = pageCfg.fields.filter((f) => f.showInTable).length;
            return (
              <article key={pageId} className="oc-page-summary-card">
                <div className="oc-page-summary-top">
                  <div>
                    <h3>{pageCfg.sidebarLabel} Config</h3>
                    <span className="oc-page-target">
                      Office title: <strong>{pageCfg.title}</strong>
                    </span>
                  </div>
                  <label className="oc-switch" title="Show or hide this page in Office">
                    <input
                      type="checkbox"
                      checked={pageCfg.enabled}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        setDraftWsConfig((prev) => ({
                          ...prev,
                          pages: {
                            ...prev.pages,
                            [pageId]: { ...prev.pages[pageId], enabled },
                          },
                        }));
                      }}
                    />
                    <span>{pageCfg.enabled ? "Visible" : "Hidden"}</span>
                  </label>
                </div>
                <p className="oc-page-summary-desc">{pageCfg.description}</p>
                <div className="oc-page-summary-meta">
                  {pageCfg.fields.length > 0 ? (
                    <span>
                      {visibleFieldCount} table columns · {customFieldCount} custom fields
                    </span>
                  ) : (
                    <span>
                      {pageCfg.widgets.filter((w) => w.enabled).length}/{pageCfg.widgets.length} widgets active
                    </span>
                  )}
                </div>
                <div className="oc-page-summary-actions">
                  <Link
                    href={routes.officeConfig(tenantSlug, officeSlug, configView)}
                    className="btn btn-secondary btn-sm"
                  >
                    Configure Page
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
