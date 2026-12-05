"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { EmptyState, StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import { slugifyTenantName } from "@/lib/data-store";
import { routes } from "@/lib/routes";
import { MonitoringModalContent } from "./MonitoringModalContent";

function subscribeNoop() {
  return () => {};
}

function CreateTenantModalForm({
  onCreated,
  onCancel,
}: {
  onCreated: (name: string, slug: string) => void;
  onCancel: () => void;
}) {
  const { store, mutate } = useQrewStore();
  const { showToast } = useUiFeedback();
  const holder = store.getAccountHolderUser();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const created = mutate((s) =>
        s.createTenantFromAccountHub({
          name,
          slug,
          ownerName: holder?.name,
          ownerEmail: holder?.email,
          userId: holder?.id,
        })
      );
      const createdSlug = store.getTenantSlug(created);
      showToast(`Created "${created.name}" at /t/${createdSlug}.`, "success");
      onCreated(created.name, createdSlug);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to create tenant.");
    }
  };

  return (
    <>
      <form onSubmit={handleSubmit}>
        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <p className="account-create-helper" style={{ margin: 0 }}>
            Creating a tenant sets up an isolated workspace at <code>/t/&lt;slug&gt;</code> with
            you as the platform-level Qrew Account holder and automatic first Tenant Admin.
          </p>

          {errorMsg ? <div className="account-inline-error">{errorMsg}</div> : null}

          <div className="form-group">
            <label htmlFor="modal-tenant-name" className="form-label">
              Tenant name
            </label>
            <input
              id="modal-tenant-name"
              type="text"
              className="form-input"
              placeholder="Northstar Logistics"
              value={name}
              onChange={(e) => {
                const next = e.target.value;
                setName(next);
                if (!slugTouched) setSlug(slugifyTenantName(next));
                setErrorMsg(null);
              }}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="modal-tenant-slug" className="form-label">
              Tenant slug
            </label>
            <input
              id="modal-tenant-slug"
              type="text"
              className="form-input font-mono"
              placeholder="northstar-logistics"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
                setErrorMsg(null);
              }}
              required
            />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            <QrewIcon name="plus" size={14} />
            <span>Create tenant</span>
          </button>
        </div>
      </form>
    </>
  );
}

export function AccountHubView({ view = "hub" }: { view?: string }) {
  const { store, mutate } = useQrewStore();
  const { openModal, closeModal, showToast } = useUiFeedback();

  const isTenantsView = view === "tenants";
  const holder = store.getAccountHolderUser();
  const holderName = holder?.name || "Rafiqul Islam";
  const holderEmail = holder?.email || "rafiqul.islam@meridian.com";

  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  let is2FAEnabled = false;
  if (hydrated && typeof window !== "undefined") {
    try {
      is2FAEnabled =
        window.localStorage.getItem("qrew_2fa_qrew-account") === "true" ||
        window.localStorage.getItem(`qrew_2fa_${holderEmail}`) === "true";
    } catch {
      is2FAEnabled = false;
    }
  }

  const organizations = store.getTenantsForAccount(holder?.id, holderEmail);
  const activeCount = organizations.filter((o) => o.status.toLowerCase() === "active").length;

  const [orgSearch, setOrgSearch] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [tenantSlug, setTenantSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredOrganizations = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter((org) => {
      const slug = store.getTenantSlug(org);
      return (
        org.name.toLowerCase().includes(q) ||
        slug.toLowerCase().includes(q) ||
        org.status.toLowerCase().includes(q)
      );
    });
  }, [organizations, orgSearch, store]);

  const handleInlineCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    try {
      const created = mutate((s) =>
        s.createTenantFromAccountHub({
          name: tenantName,
          slug: tenantSlug,
          ownerName: holderName,
          ownerEmail: holderEmail,
          userId: holder?.id,
        })
      );
      const createdSlug = store.getTenantSlug(created);
      setTenantName("");
      setTenantSlug("");
      setSlugTouched(false);
      showToast(`Created "${created.name}" at /t/${createdSlug}.`, "success");
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unable to create tenant.");
    }
  };

  const handleOpenCreateModal = () => {
    openModal({
      title: "Create tenant",
      content: (
        <CreateTenantModalForm
          onCreated={() => closeModal()}
          onCancel={closeModal}
        />
      ),
    });
  };

  const handleOpenMonitoring = (tenantId: string, name: string) => {
    openModal({
      title: `Monitoring — ${name}`,
      content: <MonitoringModalContent tenantId={tenantId} onClose={closeModal} />,
    });
  };

  const renderOrganizationsList = () => {
    if (filteredOrganizations.length === 0) {
      return (
        <EmptyState
          title={organizations.length === 0 ? "No organizations yet" : "No matching organizations"}
          description={
            organizations.length === 0
              ? "Create your first tenant organization to launch its dedicated /t/<slug> portal."
              : "Try a different organization name or slug filter."
          }
        />
      );
    }

    return (
      <div className="account-org-list">
        {filteredOrganizations.map((org) => {
          const slug = store.getTenantSlug(org);
          const isActive = org.status.toLowerCase() === "active";
          return (
            <div key={org.id} className="account-org-row">
              <div className="account-org-info">
                <div className="account-org-title-line">
                  <strong className="account-org-name">{org.name}</strong>
                  <span className="account-role-tag">qrew_account</span>
                  <StatusBadge status={isActive ? "active" : org.status.toLowerCase()} />
                </div>
                <div className="account-org-sub">
                  <span>Sub-platform:</span>
                  <code className="account-slug-code">/t/{slug}</code>
                </div>
              </div>

              <div className="account-org-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm account-monitor-btn"
                  onClick={() => handleOpenMonitoring(org.id, org.name)}
                >
                  <QrewIcon name="activity" size={14} />
                  <span>Monitoring</span>
                </button>
                <Link
                  href={routes.tenantPortal(slug)}
                  className="btn btn-primary btn-sm account-open-btn"
                >
                  <span>Open workspace</span>
                  <QrewIcon name="externalLink" size={13} />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="account-hub-page">
      <div className="account-page-header">
        <h1 className="account-page-title">
          {isTenantsView ? "My Tenants" : "Qrew Account Hub"}
        </h1>
        <div className="account-identity-strip">
          <span className="account-identity-muted">Signed in as</span>
          <strong className="account-identity-name">{holderName}</strong>
          <span className="account-badge-pill">Qrew Account</span>
          <span className="account-identity-dot" aria-hidden="true">
            ·
          </span>
          <span className="account-identity-muted">2FA:</span>
          <span className={`account-2fa-pill${is2FAEnabled ? " is-on" : ""}`}>
            {is2FAEnabled ? "On" : "Off"}
          </span>
        </div>
      </div>

      {!isTenantsView ? (
        <>
          <section className="account-kpi-grid" aria-label="Account summary metrics">
            <div className="account-kpi-card">
              <div className="account-kpi-top">
                <span className="account-kpi-label">ORGANIZATIONS</span>
                <span className="account-kpi-icon is-violet" aria-hidden="true">
                  <QrewIcon name="building2" size={16} />
                </span>
              </div>
              <div className="account-kpi-value">{organizations.length}</div>
              <p className="account-kpi-desc">Tenants accessible from your universal ID</p>
            </div>

            <div className="account-kpi-card">
              <div className="account-kpi-top">
                <span className="account-kpi-label">QREW ACCOUNT TENANTS</span>
                <span className="account-kpi-icon is-emerald" aria-hidden="true">
                  <QrewIcon name="shield" size={16} />
                </span>
              </div>
              <div className="account-kpi-value">{organizations.length}</div>
              <p className="account-kpi-desc">
                Organizations where you hold Qrew Account access
              </p>
            </div>

            <div className="account-kpi-card">
              <div className="account-kpi-top">
                <span className="account-kpi-label">ACTIVE SUB-PLATFORMS</span>
                <span className="account-kpi-icon is-sky" aria-hidden="true">
                  <QrewIcon name="globe" size={16} />
                </span>
              </div>
              <div className="account-kpi-value">{activeCount}</div>
              <p className="account-kpi-desc">
                Isolated tenant portals on <code>/t/slug</code>
              </p>
            </div>
          </section>

          <section className="account-hub-grid">
            <div className="account-panel-card">
              <div className="account-panel-header">
                <div className="account-panel-title-wrap">
                  <span className="account-panel-icon" aria-hidden="true">
                    <QrewIcon name="building2" size={16} />
                  </span>
                  <h2 className="account-panel-title">
                    Your Organizations ({organizations.length})
                  </h2>
                </div>
              </div>
              <div className="account-panel-body">{renderOrganizationsList()}</div>
            </div>

            <div className="account-panel-card">
              <div className="account-panel-header">
                <div className="account-panel-title-wrap">
                  <span className="account-panel-icon" aria-hidden="true">
                    <QrewIcon name="plus" size={16} />
                  </span>
                  <h2 className="account-panel-title">Create tenant</h2>
                </div>
              </div>
              <form className="account-panel-body account-create-form" onSubmit={handleInlineCreate}>
                <p className="account-create-helper">
                  Creating a tenant sets up an isolated workspace at{" "}
                  <code>/t/&lt;slug&gt;</code> with you as the platform-level Qrew Account holder
                  and automatic first Tenant Admin.
                </p>

                {createError ? <div className="account-inline-error">{createError}</div> : null}

                <div className="form-group">
                  <label htmlFor="hub-tenant-name" className="form-label">
                    Tenant name
                  </label>
                  <input
                    id="hub-tenant-name"
                    type="text"
                    className="form-input"
                    placeholder="Northstar Logistics"
                    value={tenantName}
                    onChange={(e) => {
                      const next = e.target.value;
                      setTenantName(next);
                      if (!slugTouched) setTenantSlug(slugifyTenantName(next));
                      setCreateError(null);
                    }}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="hub-tenant-slug" className="form-label">
                    Tenant slug
                  </label>
                  <input
                    id="hub-tenant-slug"
                    type="text"
                    className="form-input font-mono"
                    placeholder="northstar-logistics"
                    value={tenantSlug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setTenantSlug(e.target.value);
                      setCreateError(null);
                    }}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary account-create-submit">
                  <QrewIcon name="plus" size={15} />
                  <span>Create tenant</span>
                </button>
              </form>
            </div>
          </section>
        </>
      ) : (
        <section className="account-panel-card">
          <div className="account-panel-header account-panel-header-split">
            <div className="account-panel-title-wrap">
              <span className="account-panel-icon" aria-hidden="true">
                <QrewIcon name="building2" size={16} />
              </span>
              <h2 className="account-panel-title">
                Your Organizations ({filteredOrganizations.length})
              </h2>
            </div>

            <div className="account-panel-toolbar">
              <div className="account-filter-input-wrap">
                <QrewIcon name="search" size={14} className="account-filter-icon" />
                <input
                  type="search"
                  aria-label="Filter organizations"
                  placeholder="Filter organizations..."
                  className="form-input account-filter-input"
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleOpenCreateModal}
              >
                <QrewIcon name="plus" size={14} />
                <span>Create tenant</span>
              </button>
            </div>
          </div>

          <div className="account-panel-body">{renderOrganizationsList()}</div>
        </section>
      )}
    </div>
  );
}
