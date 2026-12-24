import React from "react";
import { sanitizeTransientNumeric } from "@/components/invoice-document";
import { Input } from "@/components/ui";
import type { DraftFieldErrors, InvoiceDraft } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";

interface DraftTermsFieldsProps {
  readonly draft: InvoiceDraft;
  readonly errors: DraftFieldErrors;
  readonly onChange: (patch: Partial<InvoiceDraft>, group: string) => void;
}

/** Due date, payment terms and exchange rate of a draft. */
export function DraftTermsFields({ draft, errors, onChange }: DraftTermsFieldsProps) {
  return (
    <div className={styles.formGrid}>
      <Input
        type="date"
        label="Due date"
        value={draft.dueDate ?? ""}
        error={errors.dueDate}
        onChange={(e) => onChange({ dueDate: e.target.value || null }, "dueDate")}
      />
      <Input
        label="Payment terms"
        value={draft.paymentTerms ?? ""}
        maxLength={500}
        error={errors.paymentTerms}
        onChange={(e) => onChange({ paymentTerms: e.target.value }, "paymentTerms")}
      />
      <Input
        label="Exchange rate"
        value={draft.exchangeRate ?? ""}
        inputMode="decimal"
        error={errors.exchangeRate}
        onChange={(e) => onChange({ exchangeRate: e.target.value }, "exchangeRate")}
        onBlur={() => {
          const typed = draft.exchangeRate ?? "";
          const complete = sanitizeTransientNumeric(typed);
          if (complete !== typed) onChange({ exchangeRate: complete }, "exchangeRate");
        }}
      />
    </div>
  );
}
