"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { QrewIcon } from "@/components/ui/Icons";
import { routes } from "@/lib/routes";
import type { SubscriptionPlan } from "@/lib/types";
import { DeletePlanModalContent, PlanEditorModalContent } from "./PlanModals";

function formatPrice(amount: number | undefined | null): string {
  if (amount === undefined || amount === null) return "0";
  return Number(amount).toLocaleString("en-US");
}

function buildMatrixRows(plans: SubscriptionPlan[]) {
  const coreRows: Array<{
    category: string;
    name: string;
    getter?: (p: SubscriptionPlan) => string | number;
    entitlement?: string;
  }> = [
    {
      category: "Offices & Locations",
      name: "Max Regional Offices / Ports",
      getter: (p) => (p.quotas.offices >= 999 ? "Unlimited" : p.quotas.offices),
    },
    {
      category: "User Management",
      name: "Staff & Operational Seats",
      getter: (p) => (p.quotas.staff >= 999 ? "Unlimited" : p.quotas.staff),
    },
    {
      category: "Storage & Files",
      name: "Operational Document Storage",
      getter: (p) =>
        p.quotas.storageGB >= 1000 ? `${p.quotas.storageGB / 1000} TB` : `${p.quotas.storageGB} GB`,
    },
    {
      category: "Billing & Invoicing",
      name: "Invoices Generated / Month",
      getter: (p) =>
        p.quotas.invoicesPerMonth >= 9999 ? "Unlimited" : formatPrice(p.quotas.invoicesPerMonth),
    },
    {
      category: "Billing & Invoicing",
      name: "Dynamic Formula Invoicing",
      entitlement: "Advanced Dynamic Formula Invoicing",
    },
    {
      category: "Billing & Invoicing",
      name: "Multi-Currency & FX Engine",
      entitlement: "Multi-Currency & Real-Time FX Conversion",
    },
    {
      category: "Security & Access",
      name: "Granular RBAC Matrix Builder",
      entitlement: "Custom RBAC Role Matrix Builder",
    },
    {
      category: "Security & Access",
      name: "Audit Trail Retention",
      getter: (p) =>
        p.auditRetention ||
        (p.key === "Starter"
          ? "30 Days"
          : p.key === "Standard"
            ? "90 Days"
            : p.key === "Professional"
              ? "1 Year"
              : "Unlimited Vault"),
    },
    {
      category: "Integration & API",
      name: "REST API & Webhooks Access",
      entitlement: "REST API & Webhooks Access",
    },
    {
      category: "Branding & SLA",
      name: "Custom Domain & White-labeling",
      entitlement: "Custom Domain & Tenant White-labeling",
    },
    {
      category: "Support & SLA",
      name: "Support Response SLA",
      getter: (p) =>
        p.supportSla ||
        (p.key === "Starter"
          ? "24h Standard"
          : p.key === "Standard"
            ? "8h Business"
            : p.key === "Professional"
              ? "2h Expedited"
              : "15m Dedicated TAM"),
    },
  ];

  const baselinePrefixes = [
    "up to ",
    "staff seats",
    "standard invoice",
    "standard & sectioned",
    "unlimited custom",
    "operational files",
    "dedicated secure cloud",
    "standard email",
    "priority support",
    "expedited 24/7",
    "dedicated technical account",
    "30-day audit",
    "90-day audit",
    "1-year comprehensive",
    "unlimited immutable audit",
    "dedicated account manager",
    "99.99% uptime",
    "full rest api",
    "custom domain, ssl",
    ...coreRows.filter((r) => r.entitlement).map((r) => r.entitlement!.toLowerCase()),
  ];

  const seenExtra = new Set<string>();
  plans.forEach((p) => {
    p.entitlements.forEach((ent) => {
      const lower = ent.name.trim().toLowerCase();
      if (!lower || seenExtra.has(lower)) return;
      const isBaseline = baselinePrefixes.some((prefix) => lower.includes(prefix));
      if (!isBaseline) {
        seenExtra.add(lower);
        coreRows.push({
          category: "Custom Capability",
          name: ent.name,
          entitlement: ent.name,
        });
      }
    });
  });

  return coreRows;
}

type PlansTab = "tiers" | "matrix" | "tenants";
type BillingCycle = "monthly" | "annual";

export function PlansEntitlementsView() {
  const { store, version, mutate } = useQrewStore();
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [activeTab, setActiveTab] = useState<PlansTab>("tiers");

  const plans = version >= 0 ? store.getSubscriptionPlans() : [];
  const allTenants = version >= 0 ? store.getTenants() : [];

  const getTenantsUsingPlan = (planKey: string) => {
    const target = (planKey || "").toLowerCase();
    return allTenants.filter((t) => (t.plan || "Enterprise").toLowerCase() === target);
  };

  const totalTenants = allTenants.length;
  const proTenants = allTenants.filter((t) => (t.plan || "").toLowerCase() === "professional").length;
  const enterpriseTenants = allTenants.filter(
    (t) => (t.plan || "enterprise").toLowerCase() === "enterprise"
  ).length;
  const otherTenants = Math.max(0, totalTenants - enterpriseTenants - proTenants);
  const customPlansCount = plans.filter((p) => p.isCustom).length;
  const tierNamesSummary = plans.map((p) => p.name).join(" • ");

  let estimatedMRR = 0;
  allTenants.forEach((t) => {
    const p = plans.find((plan) => plan.key.toLowerCase() === (t.plan || "enterprise").toLowerCase());
    if (p) estimatedMRR += p.monthlyPrice || 0;
  });

  const matrixRows = buildMatrixRows(plans);

  const openDeletePlanModal = (plan: SubscriptionPlan) => {
    if (!plan.isCustom) {
      showToast("Built-in subscription tiers cannot be removed.", "warning");
      return;
    }
    openModal({
      title: `Remove Custom Tier: ${plan.name}`,
      maxWidth: "500px",
      content: <DeletePlanModalContent plan={plan} onCancel={closeModal} />,
    });
  };

  const openCreatePlanModal = () => {
    openModal({
      title: "Add Custom Subscription Tier",
      maxWidth: "780px",
      className: "modal-lg",
      content: <PlanEditorModalContent existingPlan={null} onCancel={closeModal} />,
    });
  };

  const openEditPlanModal = (planIdOrKey: string) => {
    const plan = store.getSubscriptionPlan(planIdOrKey);
    if (!plan) {
      showToast("Subscription plan not found", "danger");
      return;
    }
    openModal({
      title: `Edit Subscription Plan: ${plan.name}`,
      maxWidth: "780px",
      className: "modal-lg",
      content: (
        <PlanEditorModalContent
          existingPlan={plan}
          onCancel={closeModal}
          onRequestDelete={(targetPlan) => {
            closeModal();
            window.setTimeout(() => openDeletePlanModal(targetPlan), 220);
          }}
        />
      ),
    });
  };

  const handleResetDefaults = () => {
    const customNotice =
      customPlansCount > 0
        ? ` This will also remove ${customPlansCount} custom ${customPlansCount === 1 ? "tier" : "tiers"}.`
        : "";
    confirmDialog({
      title: "Reset Subscription Pricing Tiers?",
      message: `This will reset all 4 baseline pricing tiers (Starter, Standard, Professional, Enterprise) and their feature quotas back to factory defaults.${customNotice} Existing tenants will remain unaffected.`,
      confirmText: "Reset to Factory Defaults",
      confirmClass: "btn-danger",
      icon: "refresh",
      onConfirm: () => {
        mutate((s) => s.resetSubscriptionPlans());
        showToast("Subscription pricing tiers reset to defaults", "success");
      },
    });
  };

  const quickEditTargetId =
    plans.find((p) => p.id === "plan_professional")?.id || plans[0]?.id || "plan_professional";

  return (
    <div
      className="plans-entitlements-container"
      style={{ maxWidth: "1440px", margin: "0 auto", padding: "24px 28px 60px" }}
    >
      <style>{`
        .pricing-tier-grid {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 24px;
          align-items: stretch;
          padding-top: 14px;
        }
        .pricing-tier-card-wrapper {
          flex: 0 1 calc(25% - 18px);
          min-width: 280px;
          max-width: 380px;
          display: flex;
        }
        @media (max-width: 1240px) {
          .pricing-tier-card-wrapper {
            flex: 0 1 calc(50% - 16px);
            max-width: 440px;
          }
        }
        @media (max-width: 640px) {
          .pricing-tier-card-wrapper {
            flex: 1 1 100%;
            max-width: 100%;
          }
        }
      `}</style>

      {/* Top Editorial Header & Stats Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "20px",
          marginBottom: "28px",
          paddingBottom: "24px",
          borderBottom: "1px solid var(--border-default)",
        }}
      >
        <div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              fontWeight: 600,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              color: "var(--brand-blue)",
              marginBottom: "6px",
            }}
          >
            <span>Platform Commercial Catalog</span>
            <span
              style={{
                fontSize: "10px",
                padding: "2px 8px",
                borderRadius: "var(--radius-full)",
                background: "var(--bg-subtle)",
                color: "var(--text-muted)",
                border: "1px solid var(--border-default)",
              }}
            >
              Live Pricing Engine
            </span>
          </div>
          <h1
            style={{
              fontSize: "28px",
              fontWeight: 700,
              color: "var(--text-primary)",
              letterSpacing: "-0.02em",
              margin: "0 0 8px 0",
              lineHeight: 1.2,
            }}
          >
            Plans &amp; Entitlements
          </h1>
          <p
            style={{
              fontSize: "14px",
              color: "var(--text-muted)",
              maxWidth: "760px",
              margin: 0,
              lineHeight: 1.5,
            }}
          >
            Manage subscription pricing tiers, feature gates, and operational quotas across all
            enterprise tenants. Add bespoke custom tiers, adjust monthly and annual rates, or
            fine-tune seat and office allocations with instant global synchronization.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleResetDefaults}
            title="Reset to default baseline tiers"
            style={{ fontSize: "13px", height: "38px" }}
          >
            <QrewIcon name="refresh" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => openEditPlanModal(quickEditTargetId)}
            style={{ fontSize: "13px", height: "38px" }}
          >
            <QrewIcon name="edit" />
            <span>Edit Quick Pricing</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreatePlanModal}
            style={{
              fontSize: "13px",
              height: "38px",
              background: "var(--brand-blue)",
              borderColor: "var(--brand-blue)",
              color: "#ffffff",
            }}
          >
            <QrewIcon name="plus" />
            <span>Add Custom Tier</span>
          </button>
        </div>
      </div>

      {/* Metric KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "16px",
          marginBottom: "32px",
        }}
      >
        <div
          className="card"
          style={{
            padding: "16px 20px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-default)",
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.03em",
              }}
            >
              Estimated MRR
            </span>
            <span style={{ color: "var(--accent-default)" }}>
              <QrewIcon name="dollar" />
            </span>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.2 }}>
            ${formatPrice(estimatedMRR)}
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
            Across {totalTenants} enrolled tenants
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: "16px 20px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-default)",
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.03em",
              }}
            >
              Active Tiers
            </span>
            <span style={{ color: "var(--brand-blue)" }}>
              <QrewIcon name="layers" />
            </span>
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.2 }}>
            {plans.length} Tiers
          </div>
          <div
            style={{
              fontSize: "12px",
              color: "var(--text-muted)",
              marginTop: "4px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={plans.map((p) => p.name).join(", ")}
          >
            {customPlansCount > 0
              ? `${plans.length - customPlansCount} Standard • ${customPlansCount} Custom`
              : tierNamesSummary}
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: "16px 20px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-default)",
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.03em",
              }}
            >
              Tenant Adoption
            </span>
            <span style={{ color: "var(--brand-orange)" }}>
              <QrewIcon name="tenants" />
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
            <span style={{ fontSize: "24px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1.2 }}>
              {totalTenants} Tenants
            </span>
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
            {enterpriseTenants} Enterprise &bull; {proTenants} Pro &bull; {otherTenants} Other
          </div>
        </div>

        <div
          className="card"
          style={{
            padding: "16px 20px",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-default)",
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.03em",
              }}
            >
              Enforcement Status
            </span>
            <span style={{ color: "var(--status-success)" }}>
              <QrewIcon name="shield" />
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              className="badge"
              style={{
                background: "var(--status-success-bg)",
                color: "var(--status-success)",
                border: "1px solid var(--status-success-border)",
                fontSize: "12px",
                fontWeight: 600,
                padding: "2px 10px",
              }}
            >
              Active &amp; Enforced
            </span>
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
            Strict quota checks on offices &amp; seats
          </div>
        </div>
      </div>

      {/* Controls: Sub-tabs + Billing Cycle Switcher */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          marginBottom: "28px",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            background: "var(--bg-subtle)",
            padding: "4px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--border-default)",
          }}
        >
          <button
            type="button"
            className={`btn ${activeTab === "tiers" ? "btn-secondary" : "btn-ghost"}`}
            onClick={() => setActiveTab("tiers")}
            style={{
              height: "32px",
              fontSize: "13px",
              padding: "0 14px",
              borderRadius: "var(--radius-xs)",
              fontWeight: activeTab === "tiers" ? 600 : 500,
              background: activeTab === "tiers" ? "var(--bg-surface)" : "transparent",
              boxShadow: activeTab === "tiers" ? "var(--shadow-xs)" : "none",
            }}
          >
            Pricing Tier Cards
          </button>
          <button
            type="button"
            className={`btn ${activeTab === "matrix" ? "btn-secondary" : "btn-ghost"}`}
            onClick={() => setActiveTab("matrix")}
            style={{
              height: "32px",
              fontSize: "13px",
              padding: "0 14px",
              borderRadius: "var(--radius-xs)",
              fontWeight: activeTab === "matrix" ? 600 : 500,
              background: activeTab === "matrix" ? "var(--bg-surface)" : "transparent",
              boxShadow: activeTab === "matrix" ? "var(--shadow-xs)" : "none",
            }}
          >
            Entitlements Matrix
          </button>
          <button
            type="button"
            className={`btn ${activeTab === "tenants" ? "btn-secondary" : "btn-ghost"}`}
            onClick={() => setActiveTab("tenants")}
            style={{
              height: "32px",
              fontSize: "13px",
              padding: "0 14px",
              borderRadius: "var(--radius-xs)",
              fontWeight: activeTab === "tenants" ? 600 : 500,
              background: activeTab === "tenants" ? "var(--bg-surface)" : "transparent",
              boxShadow: activeTab === "tenants" ? "var(--shadow-xs)" : "none",
            }}
          >
            Tenants Distribution ({totalTenants})
          </button>
        </div>

        {/* Billing Frequency Toggle */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            background: "var(--bg-surface)",
            padding: "4px 8px",
            borderRadius: "var(--radius-sm)",
            border: "1px solid var(--border-default)",
            userSelect: "none",
          }}
        >
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setBillingCycle("monthly")}
            style={{
              padding: 0,
              height: "auto",
              fontSize: "13px",
              fontWeight: billingCycle === "monthly" ? 600 : 400,
              color:
                billingCycle === "monthly" ? "var(--text-primary)" : "var(--text-muted)",
              cursor: "pointer",
            }}
          >
            Monthly
          </button>
          <label
            className="switch-toggle"
            style={{
              position: "relative",
              display: "inline-block",
              width: "44px",
              height: "24px",
              margin: 0,
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              id="plans-billing-toggle"
              checked={billingCycle === "annual"}
              onChange={(e) => setBillingCycle(e.target.checked ? "annual" : "monthly")}
              style={{ opacity: 0, width: 0, height: 0, position: "absolute" }}
            />
            <span
              style={{
                position: "absolute",
                cursor: "pointer",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor:
                  billingCycle === "annual"
                    ? "var(--brand-blue)"
                    : "var(--border-strong)",
                transition: ".2s",
                borderRadius: "24px",
                pointerEvents: "none",
              }}
            />
            <span
              style={{
                position: "absolute",
                height: "18px",
                width: "18px",
                left: "3px",
                bottom: "3px",
                backgroundColor: "white",
                transition: ".2s",
                borderRadius: "50%",
                transform: billingCycle === "annual" ? "translateX(20px)" : "translateX(0)",
                pointerEvents: "none",
              }}
            />
          </label>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setBillingCycle("annual")}
            style={{
              padding: 0,
              height: "auto",
              fontSize: "13px",
              fontWeight: billingCycle === "annual" ? 600 : 400,
              color:
                billingCycle === "annual" ? "var(--text-primary)" : "var(--text-muted)",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
          >
            <span>Annual</span>
            <span
              className="badge"
              style={{
                background: "var(--status-success-bg)",
                color: "var(--status-success)",
                border: "1px solid var(--status-success-border)",
                fontSize: "11px",
                fontWeight: 600,
                padding: "1px 6px",
              }}
            >
              Save ~20%
            </span>
          </button>
        </div>
      </div>

      {/* TAB 1: Pricing Tier Cards */}
      {activeTab === "tiers" ? (
        <div className="pricing-tier-grid">
          {plans.map((plan) => {
            const isPop = Boolean(plan.isPopular);
            const hasCustomColor = Boolean(plan.accentColor);
            const tierColor = plan.accentColor || (isPop ? "var(--brand-blue)" : "");
            const price = billingCycle === "annual" ? plan.annualPrice : plan.monthlyPrice;
            const billingSuffix =
              billingCycle === "annual" ? "/mo (billed annually)" : "/mo (billed monthly)";
            const tenantsCount = getTenantsUsingPlan(plan.key).length;

            return (
              <div className="pricing-tier-card-wrapper" key={plan.id}>
                <div
                  className="card pricing-tier-card"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    width: "100%",
                    background: "var(--bg-surface)",
                    border: isPop
                      ? `2px solid ${tierColor}`
                      : hasCustomColor
                      ? `1.5px solid ${tierColor}`
                      : "1px solid var(--border-default)",
                    borderTop: hasCustomColor || isPop ? `4px solid ${tierColor}` : undefined,
                    borderRadius: "var(--radius-lg)",
                    padding: "28px 24px",
                    position: "relative",
                    boxShadow: isPop ? "var(--shadow-md)" : "var(--shadow-xs)",
                    transition: "var(--transition-normal)",
                    overflow: "visible",
                  }}
                >
                  {isPop ? (
                    <div
                      style={{
                        position: "absolute",
                        top: "-13px",
                        left: "50%",
                        transform: "translateX(-50%)",
                        background: tierColor,
                        color: "#FFFFFF",
                        fontSize: "11px",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        padding: "3px 14px",
                        borderRadius: "var(--radius-full)",
                        boxShadow: "var(--shadow-xs)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      &#9733; {plan.badge || "Best Choice"}
                    </div>
                  ) : plan.badge ? (
                    <div
                      style={{
                        position: "absolute",
                        top: "-12px",
                        left: "20px",
                        background: hasCustomColor ? `${tierColor}18` : "var(--bg-subtle)",
                        color: hasCustomColor ? tierColor : "var(--text-muted)",
                        border: hasCustomColor
                          ? `1px solid ${tierColor}55`
                          : "1px solid var(--border-default)",
                        fontSize: "10.5px",
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                        padding: "2px 10px",
                        borderRadius: "var(--radius-full)",
                      }}
                    >
                      {plan.badge}
                    </div>
                  ) : null}

                  {/* Tier Header */}
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: "8px",
                        marginBottom: "8px",
                        marginTop: isPop ? "6px" : "0",
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            flexWrap: "wrap",
                            margin: "0 0 4px 0",
                          }}
                        >
                          <h3
                            style={{
                              fontSize: "20px",
                              fontWeight: 700,
                              color: "var(--text-primary)",
                              margin: 0,
                            }}
                          >
                            {plan.name}
                          </h3>
                          {plan.isCustom ? (
                            <span
                              className="badge"
                              style={{
                                background: "var(--bg-subtle)",
                                color: "var(--brand-blue)",
                                border: "1px solid var(--border-default)",
                                fontSize: "10px",
                                fontWeight: 700,
                                textTransform: "uppercase",
                                letterSpacing: "0.04em",
                                padding: "2px 7px",
                              }}
                            >
                              Custom
                            </span>
                          ) : null}
                        </div>
                        <div
                          style={{
                            fontSize: "12.5px",
                            color: "var(--text-muted)",
                            minHeight: "36px",
                            lineHeight: 1.4,
                          }}
                        >
                          {plan.tagline || ""}
                        </div>
                      </div>
                      <span
                        className="badge"
                        style={{
                          background: "var(--bg-subtle)",
                          color: "var(--text-muted)",
                          border: "1px solid var(--border-default)",
                          fontSize: "11px",
                          fontWeight: 500,
                          padding: "2px 8px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {tenantsCount} {tenantsCount === 1 ? "tenant" : "tenants"}
                      </span>
                    </div>

                    {/* Price Box */}
                    <div
                      style={{
                        margin: "20px 0 24px",
                        padding: "16px 18px",
                        borderRadius: "var(--radius-md)",
                        background: "var(--bg-subtle)",
                        border: "1px solid var(--border-subtle)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "baseline", gap: "4px" }}>
                        <span style={{ fontSize: "18px", fontWeight: 600, color: "var(--text-primary)" }}>
                          $
                        </span>
                        <span
                          style={{
                            fontSize: "36px",
                            fontWeight: 800,
                            color: "var(--text-primary)",
                            letterSpacing: "-0.03em",
                            lineHeight: 1,
                          }}
                        >
                          {formatPrice(price)}
                        </span>
                        <span
                          style={{
                            fontSize: "13px",
                            fontWeight: 500,
                            color: "var(--text-muted)",
                            marginLeft: "4px",
                          }}
                        >
                          {billingSuffix}
                        </span>
                      </div>
                      {billingCycle === "annual" ? (
                        <div
                          style={{
                            fontSize: "11.5px",
                            color: "var(--status-success)",
                            fontWeight: 500,
                            marginTop: "6px",
                          }}
                        >
                          ${formatPrice(price * 12)} billed annually (Save $
                          {formatPrice((plan.monthlyPrice - plan.annualPrice) * 12)}/yr)
                        </div>
                      ) : (
                        <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "6px" }}>
                          Annual rate available at ${formatPrice(plan.annualPrice)}/mo
                        </div>
                      )}
                    </div>

                    {/* Quick Quota Chips */}
                    <div
                      style={{
                        marginBottom: "20px",
                        paddingBottom: "16px",
                        borderBottom: "1px solid var(--border-default)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          color: "var(--text-muted)",
                          marginBottom: "10px",
                        }}
                      >
                        Resource Allocations &amp; Quotas
                      </div>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          gap: "8px 12px",
                          fontSize: "12.5px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-primary)" }}>
                          <span style={{ color: "var(--text-muted)" }}>
                            <QrewIcon name="offices" />
                          </span>
                          <span>
                            <strong>{plan.quotas.offices >= 999 ? "Unlimited" : plan.quotas.offices}</strong>{" "}
                            Offices
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-primary)" }}>
                          <span style={{ color: "var(--text-muted)" }}>
                            <QrewIcon name="users" />
                          </span>
                          <span>
                            <strong>{plan.quotas.staff >= 999 ? "Unlimited" : plan.quotas.staff}</strong>{" "}
                            Seats
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-primary)" }}>
                          <span style={{ color: "var(--text-muted)" }}>
                            <QrewIcon name="folder" />
                          </span>
                          <span>
                            <strong>
                              {plan.quotas.storageGB >= 1000
                                ? `${plan.quotas.storageGB / 1000} TB`
                                : `${plan.quotas.storageGB} GB`}
                            </strong>{" "}
                            Storage
                          </span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-primary)" }}>
                          <span style={{ color: "var(--text-muted)" }}>
                            <QrewIcon name="invoice" />
                          </span>
                          <span>
                            <strong>
                              {plan.quotas.invoicesPerMonth >= 9999
                                ? "Unlimited"
                                : plan.quotas.invoicesPerMonth}
                            </strong>{" "}
                            Invoices/mo
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Feature Entitlements List */}
                    <div>
                      <div
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.04em",
                          color: "var(--text-muted)",
                          marginBottom: "12px",
                        }}
                      >
                        Included Features &amp; Entitlements
                      </div>
                      <ul
                        style={{
                          listStyle: "none",
                          padding: 0,
                          margin: 0,
                          display: "flex",
                          flexDirection: "column",
                          gap: "9px",
                        }}
                      >
                        {plan.entitlements.map((item, idx) => (
                          <li
                            key={`${plan.id}-ent-${idx}`}
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: "8px",
                              fontSize: "13px",
                              lineHeight: 1.4,
                              color: item.included
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                              opacity: item.included ? 1 : 0.65,
                            }}
                          >
                            <span
                              style={{
                                color: item.included
                                  ? "var(--status-success)"
                                  : "var(--text-muted)",
                                flexShrink: 0,
                                marginTop: "1px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              {item.included ? (
                                <QrewIcon name="check" />
                              ) : (
                                <span style={{ display: "inline-block", width: "14px", textAlign: "center" }}>
                                  &minus;
                                </span>
                              )}
                            </span>
                            <span style={{ textDecoration: !item.included ? "line-through" : undefined }}>
                              {item.name}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Admin Action Footer */}
                  <div
                    style={{
                      marginTop: "28px",
                      paddingTop: "18px",
                      borderTop: "1px solid var(--border-default)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <button
                      type="button"
                      className={`btn ${isPop ? "btn-primary" : "btn-secondary"}`}
                      onClick={() => openEditPlanModal(plan.id)}
                      style={{
                        width: "100%",
                        height: "38px",
                        fontSize: "13px",
                        fontWeight: 600,
                        justifyContent: "center",
                        ...(isPop
                          ? {
                              background: tierColor,
                              borderColor: tierColor,
                              color: "#ffffff",
                            }
                          : hasCustomColor
                          ? {
                              borderColor: tierColor,
                              color: tierColor,
                            }
                          : {}),
                      }}
                    >
                      <QrewIcon name="edit" />
                      <span>Edit Pricing &amp; Quotas</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setActiveTab("tenants")}
                      style={{
                        width: "100%",
                        height: "32px",
                        fontSize: "12px",
                        color: "var(--text-muted)",
                        justifyContent: "center",
                      }}
                    >
                      <span>
                        View {tenantsCount} Enrolled Tenant{tenantsCount === 1 ? "" : "s"} &rarr;
                      </span>
                    </button>
                    {plan.isCustom ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => openDeletePlanModal(plan)}
                        style={{
                          width: "100%",
                          height: "32px",
                          fontSize: "12px",
                          color: "var(--status-danger)",
                          border: "1px solid rgba(220,38,38,0.22)",
                          justifyContent: "center",
                        }}
                      >
                        <QrewIcon name="trash" />
                        <span>Remove Custom Tier</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* TAB 2: Entitlement Comparison Matrix */}
      {activeTab === "matrix" ? (
        <div
          className="card"
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border-default)",
            borderRadius: "var(--radius-md)",
            overflow: "hidden",
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <div
            style={{
              padding: "16px 20px",
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "var(--bg-subtle)",
            }}
          >
            <div>
              <h3
                style={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  margin: "0 0 2px 0",
                }}
              >
                Entitlements &amp; Feature Comparison Matrix
              </h3>
              <p style={{ fontSize: "12.5px", color: "var(--text-muted)", margin: 0 }}>
                Side-by-side comparison of quotas, security entitlements, and service tier SLA
                guarantees.
              </p>
            </div>
          </div>

          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-default)", background: "var(--bg-subtle)" }}>
                  <th
                    style={{
                      padding: "12px 18px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      minWidth: "240px",
                    }}
                  >
                    Feature / Capability
                  </th>
                  {plans.map((p) => (
                    <th
                      key={p.id}
                      style={{
                        padding: "12px 16px",
                        fontWeight: 700,
                        color: "var(--text-primary)",
                        textAlign: "center",
                        minWidth: "130px",
                        background: p.isPopular ? "var(--bg-surface-hover)" : undefined,
                      }}
                    >
                      <div>{p.name}</div>
                      <div style={{ fontSize: "11.5px", fontWeight: 500, color: "var(--text-muted)" }}>
                        ${p.monthlyPrice}/mo
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixRows.map((feat, idx) => (
                  <tr
                    key={`${feat.category}-${feat.name}-${idx}`}
                    style={{
                      borderBottom: "1px solid var(--border-subtle)",
                      background: idx % 2 === 0 ? "transparent" : "var(--bg-subtle)",
                    }}
                  >
                    <td style={{ padding: "12px 18px", color: "var(--text-primary)", fontWeight: 500 }}>
                      <div>{feat.name}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                        {feat.category}
                      </div>
                    </td>
                    {plans.map((p) => {
                      let cellContent: React.ReactNode = null;
                      if (feat.getter) {
                        cellContent = (
                          <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                            {feat.getter(p)}
                          </span>
                        );
                      } else if (feat.entitlement) {
                        const ent = p.entitlements.find((e) =>
                          e.name.toLowerCase().includes(feat.entitlement!.toLowerCase())
                        );
                        const isInc = ent ? ent.included : false;
                        cellContent = isInc ? (
                          <span
                            style={{
                              color: "var(--status-success)",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              fontWeight: 600,
                            }}
                          >
                            <QrewIcon name="check" /> Included
                          </span>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>&minus;</span>
                        );
                      }
                      return (
                        <td
                          key={`${p.id}-${idx}`}
                          style={{
                            padding: "12px 16px",
                            textAlign: "center",
                            background: p.isPopular ? "rgba(37,99,235,0.02)" : undefined,
                          }}
                        >
                          {cellContent}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {/* TAB 3: Tenants on Plans Distribution */}
      {activeTab === "tenants" ? (
        <div
          className="card"
          style={{
            background: "var(--bg-surface)",
            border: "1px solid var(--border-default)",
            borderRadius: "var(--radius-md)",
            overflow: "hidden",
            boxShadow: "var(--shadow-xs)",
          }}
        >
          <div
            style={{
              padding: "16px 20px",
              borderBottom: "1px solid var(--border-default)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "var(--bg-subtle)",
            }}
          >
            <div>
              <h3
                style={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                  margin: "0 0 2px 0",
                }}
              >
                Tenant Plan Allocations
              </h3>
              <p style={{ fontSize: "12.5px", color: "var(--text-muted)", margin: 0 }}>
                List of all active tenants and their assigned subscription tier and quotas.
              </p>
            </div>
            <Link
              href={routes.platform("tenants")}
              className="btn btn-secondary"
              style={{ fontSize: "12.5px", height: "32px" }}
            >
              <span>Manage Tenants &rarr;</span>
            </Link>
          </div>

          <div className="table-responsive">
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-default)", background: "var(--bg-subtle)" }}>
                  <th style={{ padding: "12px 18px", fontWeight: 600, color: "var(--text-primary)" }}>
                    Tenant Organization
                  </th>
                  <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-primary)" }}>
                    Assigned Plan
                  </th>
                  <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-primary)" }}>
                    Effective Monthly Fee
                  </th>
                  <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-primary)" }}>
                    Resource Quota
                  </th>
                  <th style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-primary)" }}>
                    Status
                  </th>
                  <th
                    style={{
                      padding: "12px 18px",
                      fontWeight: 600,
                      color: "var(--text-primary)",
                      textAlign: "right",
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {allTenants.map((t) => {
                  const planKey = t.plan || "Enterprise";
                  const p =
                    plans.find((plan) => plan.key.toLowerCase() === planKey.toLowerCase()) ||
                    plans[plans.length - 1];
                  if (!p) return null;
                  return (
                    <tr key={t.id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "12px 18px" }}>
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>{t.name}</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>
                          {t.ownerEmail || t.ownerName || ""}
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        {(() => {
                          const badgeColor =
                            p.accentColor || (p.isPopular ? "var(--brand-blue)" : "");
                          const badgeSolid = Boolean(p.isPopular || p.accentColor);
                          return (
                            <span
                              className="badge"
                              style={{
                                background: badgeSolid ? badgeColor : "var(--bg-subtle)",
                                color: badgeSolid ? "#FFFFFF" : "var(--text-primary)",
                                border: badgeSolid
                                  ? `1px solid ${badgeColor}`
                                  : "1px solid var(--border-default)",
                                fontWeight: 600,
                                padding: "3px 10px",
                                fontSize: "11.5px",
                              }}
                            >
                              {p.isPopular ? "★ " : ""}
                              {p.name}
                            </span>
                          );
                        })()}
                      </td>
                      <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-primary)" }}>
                        ${formatPrice(p.monthlyPrice)}/mo
                      </td>
                      <td style={{ padding: "12px 16px", fontSize: "12px", color: "var(--text-muted)" }}>
                        {p.quotas.offices >= 999 ? "Unlimited" : p.quotas.offices} Offices &bull;{" "}
                        {p.quotas.staff >= 999 ? "Unlimited" : p.quotas.staff} Seats
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <span className="badge badge-success" style={{ fontSize: "11px", padding: "2px 8px" }}>
                          {t.status || "Active"}
                        </span>
                      </td>
                      <td style={{ padding: "12px 18px", textAlign: "right" }}>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => openEditPlanModal(p.id)}
                          title="Configure plan pricing"
                          style={{ height: "30px", padding: "0 8px", fontSize: "12px" }}
                        >
                          <QrewIcon name="edit" />
                          <span>Edit Tier</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
