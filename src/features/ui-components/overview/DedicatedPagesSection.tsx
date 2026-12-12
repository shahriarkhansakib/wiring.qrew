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
    </section>
  );
}
