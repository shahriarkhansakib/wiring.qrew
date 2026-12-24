import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { INVOICE_TEMPLATES_SEED } from "@/lib/seed/invoice-templates";
import { moveToNextEmpty, nextEmptyBox } from "../fill/next-empty-box";
import { InvoiceDocumentFill } from "../fill/InvoiceDocumentFill";
import { READ_ONLY_CAPABILITIES, type InvoiceDocumentEditorProps } from "../types";

const HISTORY = { canUndo: false, canRedo: false, undo: () => null, redo: () => null };
const FILLER = { ...READ_ONLY_CAPABILITIES, values: true, reservedCatalog: false };

const template = (): InvoiceDocument => structuredClone(INVOICE_TEMPLATES_SEED[0]!.document);

function render(props: Partial<InvoiceDocumentEditorProps> = {}): string {
  return renderToStaticMarkup(
    React.createElement(InvoiceDocumentFill, {
      document: template(),
      onChange: vi.fn(),
      onChangeValues: vi.fn(),
      values: { currency: "BDT", minorDigits: 2 },
      capabilities: FILLER,
      history: HISTORY,
      ...props,
    }),
  );
}

const box = (value: string, disabled = false) => ({ value, disabled, focus: vi.fn() });

/** A key pressed in `from`, inside a container that holds `boxes`. */
function press(key: string, boxes: ReturnType<typeof box>[], from: unknown, extra = {}) {
  const preventDefault = vi.fn();
  moveToNextEmpty({
    key,
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    nativeEvent: { isComposing: false },
    target: from,
    currentTarget: { querySelectorAll: () => boxes },
    preventDefault,
    ...extra,
  } as unknown as Parameters<typeof moveToNextEmpty>[0]);
  return preventDefault;
}

describe("InvoiceDocumentFill", () => {
  describe("happy paths", () => {
    it("shows boxes for typed values and text for calculated ones, with no formula or id", () => {
      const html = render();
      expect(html).toContain('aria-label="Description, line 1"');
      expect(html).toContain('aria-label="Amount, line 10"');
      expect(html).toContain("Name Of Vessel");
      expect(html).toContain("AS PER PORT TARIFF");
      expect(html).toContain("467.25"); // VAT of the first section
      expect(html).not.toMatch(/\$tok|formula|>fx</i);
      const visible = html.replace(/ (id|for|value|data-[a-z-]+|aria-describedby)="[^"]*"/g, "");
      expect(visible).not.toContain("01960000-0000");
    });

    it("moves Tab and Enter to the next empty box", () => {
      const boxes = [box("1"), box("2"), box(""), box("")];
      for (const key of ["Tab", "Enter"]) {
        expect(press(key, boxes, boxes[0])).toHaveBeenCalled();
        expect(boxes[2]!.focus).toHaveBeenCalled();
      }
      expect(nextEmptyBox(boxes, null)).toBe(boxes[2]);
    });

    it("offers reserved lines and one-off lines by permission", () => {
      expect(render()).not.toContain("Reserved lines");
      expect(render()).not.toContain("Add a line");
      const html = render({ capabilities: { ...FILLER, reservedRows: true, oneOffRows: true } });
      expect(html).toContain("Add Night navigation charge");
      expect(html).toContain("Add a line");
      expect(html).toContain("Delete PORT DUES");
    });
  });

  describe("edge cases", () => {
    it("shows a locked line and a line one may not change as text", () => {
      const document = template();
      document.sections[0]!.rows[0]!.locked = true;
      const html = render({ document });
      expect(html).not.toContain('aria-label="Amount, line 1"');
      expect(html).toContain("1,085.00");
      expect(html).toContain('aria-label="Amount, line 2"');
      expect(render({ capabilities: READ_ONLY_CAPABILITIES })).not.toContain("data-fill-box");
    });

    it("counts a deleted template line as 0 and keeps the total", () => {
      const document = template();
      const [gone] = document.sections[0]!.rows.splice(0, 1);
      document.sections[0]!.charges[0]!.formula = `{{$tok:${gone!.id}}} * 0.15`;
      const values = { currency: "BDT", minorDigits: 2, templateRows: { [gone!.id]: "PORT DUES" } };
      expect(render({ document, values })).not.toContain("cannot be calculated");
      expect(render({ document })).toContain("The total cannot be calculated");
    });

    it("lets Tab leave after the last empty box, and leaves Shift+Tab alone", () => {
      const boxes = [box(""), box("2"), box("", true)];
      expect(press("Tab", boxes, boxes[1])).not.toHaveBeenCalled();
      expect(press("Enter", boxes, boxes[1])).toHaveBeenCalled();
      expect(press("Tab", boxes, boxes[1], { shiftKey: true })).not.toHaveBeenCalled();
      expect(press("Tab", boxes, {})).not.toHaveBeenCalled();
      expect(boxes[0]!.focus).not.toHaveBeenCalled();
    });
  });

  describe("error cases", () => {
    it("says why there is no total, once, without naming ids", () => {
      const document = template();
      document.grandTotal.formula = "{{$tok:nobody}}";
      const html = render({ document });
      expect(html.match(/Formula references a missing or deleted item/g)).toHaveLength(1);
      expect(html).toContain("Unavailable");
      expect(html).not.toContain("nobody");
    });

    it("shows a refused line under the line", () => {
      const { id: sectionId, rows } = template().sections[0]!;
      const location = { kind: "row" as const, sectionId, rowId: rows[0]!.id };
      const message = "This row is locked, so its values cannot change.";
      const html = render({ errors: [{ code: "TYPE_MISMATCH", message, location }] });
      expect(html).toContain(message);
      expect(html).not.toContain("cannot be calculated");
    });
  });
});
