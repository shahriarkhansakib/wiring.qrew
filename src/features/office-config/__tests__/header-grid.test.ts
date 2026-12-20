import { describe, expect, it } from "vitest";
import { DEFAULT_DATA } from "@/lib/seed-data";
import { getWorkspacePageTitle } from "@/lib/routes";
import type { InvoiceTemplate } from "@/lib/types";
import {
  applyOperationalFileToTemplate,
  autoBalanceGrid,
  clearGridCell,
  deleteGridCol,
  deleteGridRow,
  ensureHeaderGrid,
  evaluateCenterCrossingCol,
  evaluateCenterCrossingRow,
  getCellCapabilities,
  insertGridCol,
  insertGridRow,
  insertPremadeDeliverableIntoSection,
  MAX_GRID_COLS,
  mergeGridCell,
  shiftInsertGridCell,
  splitGridCell,
} from "../header-grid";

function clonePda(): InvoiceTemplate {
  return JSON.parse(JSON.stringify(DEFAULT_DATA.invoiceTemplates[0])) as InvoiceTemplate;
}

describe("HeaderGrid layout helpers", () => {
  describe("happy paths", () => {
    it("initializes a 2-column matrix from headerFields and evaluates center-crossing bounds", () => {
      const tpl = clonePda();
      const grid = ensureHeaderGrid(tpl);

      expect(grid.colsCount).toBe(2);
      expect(grid.rowsCount).toBe(6);
      expect(grid.cells).toHaveLength(12);
      expect(grid.cells[0]?.key).toBe("NAME");

      const rowBounds = [
        { row: 0, top: 0, bottom: 40, height: 40, mid: 20 },
        { row: 1, top: 40, bottom: 80, height: 40, mid: 60 },
        { row: 2, top: 80, bottom: 120, height: 40, mid: 100 },
      ];
      expect(evaluateCenterCrossingRow(62, rowBounds, 0)).toBe(0);
      expect(evaluateCenterCrossingRow(65, rowBounds, 0)).toBe(1);
      expect(evaluateCenterCrossingRow(16, rowBounds, 1)).toBe(0);

      const colBounds = [
        { col: 0, left: 0, right: 200, mid: 100 },
        { col: 1, left: 200, right: 400, mid: 300 },
      ];
      expect(evaluateCenterCrossingCol(205, colBounds, 0)).toBe(1);
      expect(evaluateCenterCrossingCol(195, colBounds, 1)).toBe(0);

      expect(getWorkspacePageTitle("office", "clients")).toBe("Clients");
      expect(getWorkspacePageTitle("office", "files")).toBe("Files");
      expect(getWorkspacePageTitle("office-config", "roles-permissions")).toBe(
        "Roles and Permissions"
      );
      expect(getWorkspacePageTitle("platform", "tenants")).toBeNull();
    });

    it("inserts, deletes, merges, splits, and auto-balances cells", () => {
      let tpl = clonePda();
      ensureHeaderGrid(tpl);

      tpl = insertGridRow(tpl, 1);
      expect(tpl.headerGrid?.rowsCount).toBe(7);

      const rowDel = deleteGridRow(tpl, 1);
      expect(rowDel.error).toBeUndefined();
      expect(rowDel.template.headerGrid?.rowsCount).toBe(6);
      tpl = rowDel.template;

      tpl = insertGridCol(tpl, 2).template;
      const caps = getCellCapabilities(tpl.headerGrid!, 0, 0);
      expect(caps.canMergeRight).toBe(true);
      expect(caps.canMergeDown).toBe(true);

      tpl = mergeGridCell(tpl, 0, 1, "right");
      expect(tpl.headerGrid?.cells.find((c) => c.row === 0 && c.col === 1)?.colspan).toBe(2);

      tpl = splitGridCell(tpl, 0, 1);
      expect(tpl.headerGrid?.cells.find((c) => c.row === 0 && c.col === 1)?.colspan).toBe(1);
      expect(tpl.headerGrid?.cells.some((c) => c.row === 0 && c.col === 2 && c.empty)).toBe(true);

      const pruned = autoBalanceGrid(tpl);
      expect(pruned.headerGrid?.colsCount).toBe(2);
      expect(pruned.headerGrid?.rowsCount).toBe(6);
      expect(pruned.headerFields).toHaveLength(12);
    });

    it("supports shiftInsertGridCell same-column, cross-column, and preset helpers", () => {
      const tpl = clonePda();
      ensureHeaderGrid(tpl);

      const firstId = tpl.headerGrid!.cells.find((c) => c.row === 0 && c.col === 0)!.id;
      const sameColMoved = shiftInsertGridCell(tpl, 0, 0, 2, 0);
      expect(sameColMoved.headerGrid?.cells.find((c) => c.row === 2 && c.col === 0)?.id).toBe(
        firstId
      );
      expect(sameColMoved.headerGrid?.rowsCount).toBe(6);

      const crossColMoved = shiftInsertGridCell(tpl, 0, 0, 1, 1);
      expect(crossColMoved.headerGrid?.rowsCount).toBe(7);
      expect(crossColMoved.headerGrid?.cells.find((c) => c.row === 1 && c.col === 1)?.id).toBe(
        firstId
      );
      expect(crossColMoved.headerFields).toHaveLength(12);

      const applied = applyOperationalFileToTemplate(tpl, DEFAULT_DATA.operationalFiles[0]);
      expect(applied.sourceFileId).toBe(DEFAULT_DATA.operationalFiles[0].id);

      const inserted = insertPremadeDeliverableIntoSection(
        applied,
        DEFAULT_DATA.premadeDeliverables[0],
        applied.sections[0].id
      );
      expect(inserted).not.toBeNull();
      expect(inserted!.template.sections[0].rows.some((r) => r.token === "PILOT_FEE")).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("preserves active columns on autoBalanceGrid and deduplicates premade deliverable tokens", () => {
      let tpl = clonePda();
      ensureHeaderGrid(tpl);
      tpl = insertGridCol(tpl, 2).template;

      const beforeIds = new Set(tpl.headerGrid!.cells.filter((c) => !c.empty).map((c) => c.id));
      tpl = shiftInsertGridCell(tpl, 0, 0, 0, 2);
      const balanced3 = autoBalanceGrid(tpl);
      expect(balanced3.headerGrid?.colsCount).toBe(3);
      expect(balanced3.headerGrid?.rowsCount).toBe(4);
      expect(balanced3.headerFields).toHaveLength(12);
      const afterIds = new Set(balanced3.headerGrid!.cells.filter((c) => !c.empty).map((c) => c.id));
      expect(afterIds).toEqual(beforeIds);

      const cleared = clearGridCell(balanced3, 0, 0);
      expect(cleared.headerGrid?.cells.find((c) => c.row === 0 && c.col === 0)?.empty).toBe(true);

      const firstInsert = insertPremadeDeliverableIntoSection(
        cleared,
        DEFAULT_DATA.premadeDeliverables[0],
        cleared.sections[0].id
      )!;
      const secondInsert = insertPremadeDeliverableIntoSection(
        firstInsert.template,
        DEFAULT_DATA.premadeDeliverables[0],
        cleared.sections[0].id
      )!;
      expect(secondInsert.template.sections[0].rows.some((r) => r.token === "PILOT_FEE_1")).toBe(
        true
      );
    });
  });

  describe("error cases", () => {
    it("enforces MAX_GRID_COLS, single-row/single-col minimums, and null return on unknown section", () => {
      let tpl = clonePda();
      ensureHeaderGrid(tpl);

      for (let i = 2; i < MAX_GRID_COLS; i++) {
        const colRes = insertGridCol(tpl, i);
        expect(colRes.error).toBeUndefined();
        tpl = colRes.template;
      }
      expect(tpl.headerGrid?.colsCount).toBe(MAX_GRID_COLS);

      const overflow = insertGridCol(tpl, 0);
      expect(overflow.error).toBeDefined();

      const colDel = deleteGridCol(tpl, 2);
      expect(colDel.error).toBeUndefined();
      expect(colDel.template.headerGrid?.colsCount).toBe(MAX_GRID_COLS - 1);

      const singleCellTpl: InvoiceTemplate = {
        ...clonePda(),
        headerFields: [{ key: "NAME", label: "Name", value: "Only" }],
        headerGrid: undefined,
      };
      ensureHeaderGrid(singleCellTpl);
      const delLastCol = deleteGridCol(singleCellTpl, 1).template;
      expect(deleteGridCol(delLastCol, 0).error).toBeDefined();
      expect(deleteGridRow(delLastCol, 0).error).toBeDefined();

      expect(
        insertPremadeDeliverableIntoSection(
          singleCellTpl,
          DEFAULT_DATA.premadeDeliverables[0],
          "nonexistent_section"
        )
      ).toBeNull();
    });
  });
});
