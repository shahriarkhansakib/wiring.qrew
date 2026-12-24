import type { Column, Row } from "@/lib/formula";

/**
 * The reserved line a new row was inserted from, if any, as Qrew's `catalogItem` decides it: same
 * formula and description, and for a locked line every cell. Shared by the mock and the editors.
 */
export function catalogItem(
  row: Pick<Row, "cells" | "formula">,
  catalog: readonly Row[],
  columns: readonly Column[],
): Row | undefined {
  const cell = (cells: Row["cells"], id: string) => cells[id] ?? "";
  const description = columns.find((column) => column.role === "description")?.id;
  const matches = (item: Row) => {
    if (row.formula !== item.formula) return false;
    const same = (id: string) => cell(row.cells, id) === cell(item.cells, id);
    if (item.locked) return columns.every((column) => same(column.id));
    if (description && cell(item.cells, description) !== "") return same(description);
    const filled = columns.filter((column) => cell(item.cells, column.id) !== "");
    return (filled.length > 0 || item.formula !== null) && filled.every((column) => same(column.id));
  };
  return catalog.find((item) => item.locked && matches(item)) ?? catalog.find(matches);
}
