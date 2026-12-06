"use client";

import React from "react";
import Link from "next/link";
import { UiComponentsTableView } from "../UiComponentsTableView";
import { SectionHeading } from "./SectionHeading";

export function DedicatedPagesSection() {
  return (
    <section id="table" className="design-ref-section" aria-labelledby="table-demo-heading">
      <SectionHeading
        id="table-demo-heading"
        title="Interactive Data Table"
        info="Full-featured data grid with column resizing, multi-cell click filters, search highlighting, and Active/Archive tabs."
        rightSlot={
          <Link href="/ui-components/table" className="design-dedicated-link">
            Open full page →
          </Link>
        }
      />

      <UiComponentsTableView embedded maxRows={4} />
    </section>
  );
}
