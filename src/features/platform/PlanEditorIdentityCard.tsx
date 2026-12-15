"use client";

import React from "react";
import { Input, Select } from "@/components/ui";
import { useTerms } from "@/lib/terms";
import type { FieldErrors, PlanFormField } from "./plans-helpers";
import styles from "./PlanModals.module.css";

interface PlanEditorIdentityCardProps {
  readonly canEditName: boolean;
  readonly isCustomTier: boolean;
  readonly name: string;
  readonly badge: string;
  readonly tagline: string;
  readonly currency: string;
  readonly monthlyPrice: string;
  readonly annualPrice: string;
  readonly savingsPct: number | null;
  readonly offices: string;
  readonly staff: string;
  readonly storageGB: string;
  readonly invoicesPerMonth: string;
  readonly auditRetention: string;
  readonly supportSla: string;
  readonly fieldErrors: FieldErrors;
  readonly currencyOptions: ReadonlyArray<{ value: string; label: string }>;
  readonly fieldId: (field: PlanFormField) => string;
  readonly onNameChange: (value: string) => void;
  readonly onBadgeChange: (value: string) => void;
  readonly onTaglineChange: (value: string) => void;
  readonly onCurrencyChange: (value: string) => void;
  readonly onMonthlyPriceChange: (value: string) => void;
  readonly onAnnualPriceChange: (value: string) => void;
  readonly onOfficesChange: (value: string) => void;
  readonly onStaffChange: (value: string) => void;
  readonly onStorageGBChange: (value: string) => void;
  readonly onInvoicesPerMonthChange: (value: string) => void;
  readonly onAuditRetentionChange: (value: string) => void;
  readonly onSupportSlaChange: (value: string) => void;
}

export function PlanEditorIdentityCard({
  canEditName,
  isCustomTier,
  name,
  badge,
  tagline,
  currency,
  monthlyPrice,
  annualPrice,
  savingsPct,
  offices,
  staff,
  storageGB,
  invoicesPerMonth,
  auditRetention,
  supportSla,
  fieldErrors,
  currencyOptions,
  fieldId,
  onNameChange,
  onBadgeChange,
  onTaglineChange,
  onCurrencyChange,
  onMonthlyPriceChange,
  onAnnualPriceChange,
  onOfficesChange,
  onStaffChange,
  onStorageGBChange,
  onInvoicesPerMonthChange,
  onAuditRetentionChange,
  onSupportSlaChange,
}: PlanEditorIdentityCardProps) {
  const t = useTerms();
  return (
    <div className={styles.card}>
      <div className={`${styles.identityGrid}${canEditName ? ` ${styles.identityGridWithName}` : ""}`}>
        {canEditName ? (
          <Input
            id={fieldId("name")}
            label="Tier Name"
            type="text"
            required
            value={name}
            error={fieldErrors.name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="e.g. Enterprise Plus"
          />
        ) : null}

        <Input
          id={fieldId("badge")}
          label="Badge Text"
          type="text"
          value={badge}
          error={fieldErrors.badge}
          onChange={(e) => onBadgeChange(e.target.value)}
          placeholder="Best Choice"
        />

        <Input
          id={fieldId("tagline")}
          label="Tagline"
          type="text"
          value={tagline}
          error={fieldErrors.tagline}
          onChange={(e) => onTaglineChange(e.target.value)}
          placeholder={`Designed for growing ${t.office} operations`}
        />
      </div>

      <div className={styles.divider} />

      <div className={styles.pricingGrid}>
        <Select
          id={fieldId("currency")}
          label="Currency"
          value={currency}
          error={fieldErrors.currency}
          onChange={(e) => onCurrencyChange(e.target.value)}
          options={[...currencyOptions]}
        />

        <Input
          id={fieldId("monthlyPrice")}
          label={`Monthly Price (${currency})`}
          type="text"
          inputMode="decimal"
          required
          value={monthlyPrice}
          error={fieldErrors.monthlyPrice}
          onChange={(e) => onMonthlyPriceChange(e.target.value)}
        />

        <Input
          id={fieldId("annualPrice")}
          label={
            savingsPct !== null
              ? `Annual Rate / Mo (${currency}) · Save ${savingsPct}%`
              : `Annual Rate / Mo (${currency})`
          }
          type="text"
          inputMode="decimal"
          required
          value={annualPrice}
          error={fieldErrors.annualPrice}
          onChange={(e) => onAnnualPriceChange(e.target.value)}
        />
      </div>

      <div className={styles.divider} />

      <div className={`${styles.quotasGrid}${isCustomTier ? ` ${styles.quotasGridWithSla}` : ""}`}>
        <Input
          id={fieldId("offices")}
          label={`${t.Offices} (999=∞)`}
          type="number"
          min={1}
          required
          value={offices}
          error={fieldErrors.offices}
          onChange={(e) => onOfficesChange(e.target.value)}
        />
        <Input
          id={fieldId("staff")}
          label="Staff (999=∞)"
          type="number"
          min={1}
          required
          value={staff}
          error={fieldErrors.staff}
          onChange={(e) => onStaffChange(e.target.value)}
        />
        <Input
          id={fieldId("storageGB")}
          label="Storage (GB)"
          type="number"
          min={1}
          required
          value={storageGB}
          error={fieldErrors.storageGB}
          onChange={(e) => onStorageGBChange(e.target.value)}
        />
        <Input
          id={fieldId("invoicesPerMonth")}
          label="Invoices / Mo"
          type="number"
          min={1}
          required
          value={invoicesPerMonth}
          error={fieldErrors.invoicesPerMonth}
          onChange={(e) => onInvoicesPerMonthChange(e.target.value)}
        />
        {isCustomTier ? (
          <>
            <Input
              id={fieldId("auditRetention")}
              label="Audit Retention"
              type="text"
              value={auditRetention}
              error={fieldErrors.auditRetention}
              onChange={(e) => onAuditRetentionChange(e.target.value)}
              placeholder="e.g. 1 Year"
            />
            <Input
              id={fieldId("supportSla")}
              label="Support SLA"
              type="text"
              value={supportSla}
              error={fieldErrors.supportSla}
              onChange={(e) => onSupportSlaChange(e.target.value)}
              placeholder="e.g. 2h Expedited"
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
