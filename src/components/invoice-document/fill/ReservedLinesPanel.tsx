"use client";

import React, { useState } from "react";
import { Button, Input, QrewIcon, Select } from "@/components/ui";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { rowLabel } from "@/lib/invoice-template-rows";
import styles from "./InvoiceDocumentFill.module.css";

interface ReservedLinesPanelProps {
  readonly document: InvoiceDocument;
  /** The section a line goes to. */
  readonly sectionId: string;
  readonly sectionTitles: readonly { readonly value: string; readonly label: string }[];
  readonly onSectionChange: (sectionId: string) => void;
  readonly onAdd: (reservedRowId: string) => void;
}

/** The lines a template keeps ready: search, then one click adds one. */
export function ReservedLinesPanel({
  document,
  sectionId,
  sectionTitles,
  onSectionChange,
  onAdd,
}: ReservedLinesPanelProps) {
  const [search, setSearch] = useState("");
  const lines = document.reservedRows.map((row, index) => ({
    id: row.id,
    name: rowLabel(row, document.columns) || `Reserved line ${index + 1}`,
  }));
  const wanted = search.trim().toLowerCase();
  const found = lines.filter((line) => line.name.toLowerCase().includes(wanted));

  return (
    <aside className={`${styles.panel} ${styles.reserved}`} aria-label="Reserved lines">
      <h3 className={styles.sectionTitle}>Reserved lines</h3>
      <Input
        size="sm"
        type="search"
        label="Search lines"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {sectionTitles.length > 1 ? (
        <Select
          size="sm"
          label="Add to"
          value={sectionId}
          options={[...sectionTitles]}
          onChange={(e) => onSectionChange(e.target.value)}
        />
      ) : null}
      {found.length === 0 ? (
        <p className={styles.empty}>No reserved line has “{search.trim()}” in its name.</p>
      ) : (
        <ul className={styles.reservedList}>
          {found.map((line) => (
            <li key={line.id}>
              <Button
                size="sm"
                variant="ghost"
                className={styles.reservedLine}
                aria-label={`Add ${line.name}`}
                leftIcon={<QrewIcon name="plus" size={14} />}
                onClick={() => onAdd(line.id)}
              >
                {line.name}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
