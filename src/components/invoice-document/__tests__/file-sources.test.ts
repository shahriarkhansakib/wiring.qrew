import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SetupScopeProvider, type SetupScope } from "@/api";
import { useFileSources } from "../useFileSources";

/** The permission keys the hook asked about. */
const asked = vi.hoisted(() => [] as string[]);
vi.mock("@/components/providers/AccessProvider", () => ({
  useCan: (key: string) => {
    asked.push(key);
    return { allowed: true };
  },
}));

/** Renders the hook once and returns the keys of its enabled queries. */
function queriesFor(scope: SetupScope, enabled = true): string[] {
  const client = new QueryClient();
  function Probe() {
    useFileSources("t1", "o1", enabled);
    return null;
  }
  renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(SetupScopeProvider, { value: scope }, createElement(Probe)),
    ),
  );
  return client
    .getQueryCache()
    .getAll()
    .filter((query) => (query.options as { enabled?: boolean }).enabled !== false)
    .map((query) => JSON.stringify(query.queryKey));
}

describe("useFileSources", () => {
  beforeEach(() => {
    asked.length = 0;
  });

  describe("happy paths", () => {
    it("reads the office's own routes and key in the office", () => {
      const queries = queriesFor("office");
      expect(asked).toContain("office.expense_category.read");
      expect(queries.some((key) => key.includes("platform"))).toBe(false);
      expect(queries.some((key) => key.includes("field-definitions"))).toBe(true);
    });

    it("reads the platform mirrors with the platform key on the platform pages", () => {
      const queries = queriesFor("platform");
      expect(asked).toContain("platform.office.module.read");
      expect(asked).not.toContain("office.expense_category.read");
      expect(queries.some((key) => key.includes("platform-setup"))).toBe(true);
    });
  });
});
