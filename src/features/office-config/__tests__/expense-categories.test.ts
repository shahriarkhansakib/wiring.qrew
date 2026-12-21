import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { officeKeys } from "@/api";
import type { ExpenseCategoryDto } from "@/contracts";
import { ExpenseCategoriesSection } from "../ExpenseCategoriesSection";

const mockCan = vi.fn<(perm: string) => boolean>(() => true);
vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (perm: string) => ({ allowed: mockCan(perm) }),
}));
vi.mock("@/components/providers/UiFeedbackProvider", () => ({
  useUiFeedback: () => ({ showToast: vi.fn() }),
}));

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a50";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";

function render(qc: QueryClient): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(ExpenseCategoriesSection, {
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
      })
    )
  );
}

describe("ExpenseCategoriesSection", () => {
  beforeEach(() => {
    mockCan.mockReturnValue(true);
  });

  describe("happy paths", () => {
    it("renders active and archived categories with EXP_<TOKEN> formula tokens and management actions", () => {
      const categories: ExpenseCategoryDto[] = [
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a71",
          name: "Fuel",
          token: "FUEL",
          status: "active",
          createdAt: "2026-12-03T00:00:00.000Z",
        },
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a72",
          name: "Legacy Wharfage",
          token: "WHARFAGE",
          status: "archived",
          createdAt: "2026-12-03T00:00:00.000Z",
        },
      ];
      const qc = new QueryClient();
      qc.setQueryData(officeKeys.expenseCategories.list(TENANT_ID, OFFICE_ID), {
        items: categories,
      });

      const html = render(qc);
      expect(html).toContain("Fuel");
      expect(html).toContain("EXP_FUEL");
      expect(html).toContain("Legacy Wharfage");
      expect(html).toContain("EXP_WHARFAGE");
      expect(html).toContain("Add Category");
      expect(html).toContain("Archive");
    });
  });

  describe("edge cases", () => {
    it("hides Add, Edit, and Archive actions when user only has read permission", () => {
      mockCan.mockImplementation((perm) => perm === "office.expense_category.read");
      const qc = new QueryClient();
      qc.setQueryData(officeKeys.expenseCategories.list(TENANT_ID, OFFICE_ID), {
        items: [
          {
            id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a71",
            name: "Fuel",
            token: "FUEL",
            status: "active",
            createdAt: "2026-12-03T00:00:00.000Z",
          },
        ],
      });

      const html = render(qc);
      expect(html).toContain("EXP_FUEL");
      expect(html).not.toContain("Add Category");
      expect(html).not.toContain(">Edit<");
      expect(html).not.toContain(">Archive<");
    });
  });

  describe("error cases", () => {
    it("renders Access restricted when user lacks office.expense_category.read", () => {
      mockCan.mockReturnValue(false);
      const qc = new QueryClient();
      expect(render(qc)).toContain("Access restricted");
    });
  });
});
