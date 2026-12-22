"use client";

import React from "react";
import Link from "next/link";
import { routes } from "@/lib/routes";
import { UiComponentsTableView } from "../UiComponentsTableView";
import { SectionHeading } from "./SectionHeading";
import styles from "./overview.module.css";

export function DedicatedPagesSection() {
  return (
    <section id="table" className={styles.section} aria-labelledby="table-demo-heading">
      <SectionHeading
        id="table-demo-heading"
        title="Interactive Data Table"
        info="Full-featured data grid with column resizing, multi-cell click filters, search highlighting, and Active/Archive tabs."
        rightSlot={
          <Link href={routes.docs("ui-components/table")} className={styles.dedicatedLink}>
            Open full page →
          </Link>
        }
      />

      <UiComponentsTableView embedded maxRows={4} />

      <SectionHeading
        id="invoice-document-demo-heading"
        title="Invoice Document Editor"
        info="Shared document editor for invoice templates and invoices with live decimal formulas, header grid, and capability gating."
        rightSlot={
          <Link href={routes.docs("ui-components/invoice-document")} className={styles.dedicatedLink}>
            Open full page →
          </Link>
        }
      />

      <SectionHeading
        id="invoice-paper-demo-heading"
        title="Invoice Paper (Print & Preview)"
        info="Read-only computed invoice view with A4 print styles, repeated table headings, and dark-mode print isolation."
        rightSlot={
          <Link href={routes.docs("ui-components/invoice-paper")} className={styles.dedicatedLink}>
            Open Invoice Paper gallery →
          </Link>
        }
      />
    </section>
  );
}
