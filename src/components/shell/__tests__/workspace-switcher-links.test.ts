import { describe, expect, it } from "vitest";
import { getWorkspaceSwitcherLinks } from "../workspace-switcher-links";

describe("workspace-switcher-links", () => {
  describe("happy paths", () => {
    it("includes the Docs workspace pill in mock and hybrid modes", () => {
      const mockDocs = getWorkspaceSwitcherLinks("mock").find((item) => item.id === "docs");
      const hybridDocs = getWorkspaceSwitcherLinks("hybrid").find((item) => item.id === "docs");
      expect(mockDocs?.href).toBe("/docs/ui-components/design-system");
      expect(hybridDocs?.href).toBe("/docs/ui-components/design-system");
    });
  });

  describe("edge cases", () => {
    it("omits the Docs workspace pill when NEXT_PUBLIC_API_MODE=http", () => {
      expect(getWorkspaceSwitcherLinks("http").some((item) => item.id === "docs")).toBe(false);
    });
  });
});
