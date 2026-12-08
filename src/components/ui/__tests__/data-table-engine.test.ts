import { describe, expect, it } from "vitest";
import {
  createEmptyFilterState,
  filterDataTableRows,
  hasActiveDataTableFilters,
  type DataTableEngineColumn,
} from "../index";

interface Row {
  id: string;
  code: string;
}

const COLS: DataTableEngineColumn<Row>[] = [
  { key: "code", header: "Code", filterValue: (r) => r.code, sortValue: (r) => r.code },
];

describe("DataTable engine exactFilters", () => {
  it("matches exact cell values and reports active filter state", () => {
    const rows: Row[] = [
      { id: "1", code: "EXP-001" },
      { id: "2", code: "EXP-0010" },
    ];

    expect(hasActiveDataTableFilters(createEmptyFilterState())).toBe(false);
    expect(
      hasActiveDataTableFilters({
        ...createEmptyFilterState(),
        exactFilters: { code: "EXP-001" },
      })
    ).toBe(true);

    const matched = filterDataTableRows(rows, COLS, {
      ...createEmptyFilterState(),
      exactFilters: { code: "EXP-001" },
    });
    expect(matched.map((r) => r.id)).toEqual(["1"]);
  });
});
