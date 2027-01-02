import React from "react";
import { Button } from "./button";
import type { DataTableFilterChip } from "./data-table-engine";
import styles from "./DataTable.module.css";

/** The active column filters, each removable alone. Shown also while loading and after an error. */
export function DataTableFilterChips({
  chips,
  onRemove,
  onClearAll,
}: {
  chips: readonly DataTableFilterChip[];
  onRemove: (chip: DataTableFilterChip) => void;
  onClearAll: () => void;
}) {
  if (chips.length === 0) return null;
  return (
    <div className={styles.chips} role="group" aria-label="Active filters">
      {chips.map((chip) => (
        <span key={`${chip.kind}-${chip.key}`} className={styles.chip}>
          <span className={styles.chipText}>{chip.text}</span>
          <button
            type="button"
            className={styles.chipRemove}
            data-filter-key={chip.key}
            aria-label={`Remove filter ${chip.text}`}
            title="Remove filter"
            onClick={() => onRemove(chip)}
          >
            <span aria-hidden="true">×</span>
          </button>
        </span>
      ))}
      <Button size="sm" variant="ghost" onClick={onClearAll}>
        Clear all
      </Button>
    </div>
  );
}
