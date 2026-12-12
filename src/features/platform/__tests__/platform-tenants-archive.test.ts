import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { PlatformArchiveView } from "../PlatformArchiveView";
import { PlatformTenantsView } from "../PlatformTenantsView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/platform/tenants",
}));

vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: () => ({ allowed: true, reason: "granted" }),
}));

function renderWithProviders(element: React.ReactElement): string {
  const client = createQueryClient();
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(UiFeedbackProvider, null, element)
    )
  );
}

describe("PlatformTenantsView and PlatformArchiveView", () => {
  describe("happy paths", () => {
    it("renders PlatformTenantsView loading skeleton and header without legacy store", () => {
      const html = renderWithProviders(React.createElement(PlatformTenantsView));
      expect(html).toContain("All Tenants");
      expect(html).toContain("Create Tenant");
      expect(html).toContain("Loading tenants");
    });

    it("renders PlatformArchiveView loading state and Active Tenants link", () => {
      const html = renderWithProviders(React.createElement(PlatformArchiveView));
      expect(html).toContain("Archived Organizations");
      expect(html).toContain("Active Tenants");
    });
  });

  describe("edge cases", () => {
    it("renders archive search input with accessible label", () => {
      const html = renderWithProviders(React.createElement(PlatformArchiveView));
      expect(html).toContain('id="archive-search-input"');
      expect(html).toContain("0 Archived Organizations");
    });
  });

  describe("error cases", () => {
    it("renders without throwing when query cache has no initial data", () => {
      expect(() => renderWithProviders(React.createElement(PlatformTenantsView))).not.toThrow();
      expect(() => renderWithProviders(React.createElement(PlatformArchiveView))).not.toThrow();
    });
  });
});
