import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SegmentedPills } from "../SegmentedPills";
import styles from "../SegmentedPills.module.css";

const options = [
  { id: "all", label: "All" },
  { id: "owed", label: "Owed" },
];

function render(activeId: string, list = options) {
  return renderToStaticMarkup(
    React.createElement(SegmentedPills, { options: list, activeId, onChange: vi.fn() })
  );
}

describe("SegmentedPills", () => {
  describe("happy paths", () => {
    it("marks only the active option as selected", () => {
      const html = render("owed");
      expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
      expect(html).toMatch(/aria-selected="true" data-pill-id="owed"/);
    });

    it("takes every class from its CSS Module, so no pill is left unstyled", () => {
      for (const key of ["track", "glider", "pill", "active"]) expect(styles[key]).toBeTruthy();
      const html = render("all");
      expect(html).toContain(`class="${styles.track}"`);
      expect(html).toContain(`class="${styles.pill} ${styles.active}"`);
      expect(html).not.toContain("segmented-pill");
    });
  });

  describe("edge cases", () => {
    it("renders an empty track when there are no options", () => {
      expect(render("all", [])).not.toContain("<button");
    });
  });

  describe("error cases", () => {
    it("selects nothing when the active id matches no option", () => {
      expect(render("missing")).not.toContain('aria-selected="true"');
    });
  });
});
