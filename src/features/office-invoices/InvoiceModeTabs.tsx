import React from "react";
import { Tabs } from "@/components/ui";
import styles from "./OfficeInvoices.module.css";

export type InvoiceMode = "fill" | "preview" | "edit";

const LABELS: Record<InvoiceMode, string> = { fill: "Fill", preview: "Preview", edit: "Edit" };

interface InvoiceModeTabsProps {
  readonly modes: readonly InvoiceMode[];
  readonly active: InvoiceMode;
  readonly onChange: (mode: InvoiceMode) => void;
}

/** Fill, Preview and Edit look at the same edits, so switching never loses any. */
export function InvoiceModeTabs({ modes, active, onChange }: InvoiceModeTabsProps) {
  if (modes.length < 2) return null;
  return (
    <div className={styles.noPrint}>
      <Tabs
        ariaLabel="Invoice views"
        activeId={active}
        onChange={(id) => onChange(modes.find((mode) => mode === id) ?? "fill")}
        items={modes.map((id) => ({ id, label: LABELS[id] }))}
      />
    </div>
  );
}
