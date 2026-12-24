import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PermissionCatalogItemDto } from "@/contracts";
import { permissionLabel } from "@/lib/permission-sensitivity";
import { TenantRoleDisplayTab } from "../TenantRoleDisplayTab";
import { TenantRolePermissionsTab } from "../TenantRolePermissionsTab";

const PERMISSION = {
  key: "office.member.add",
  moduleKey: "members",
  scopeTypes: ["office"],
  description: "Add members to an office",
} as unknown as PermissionCatalogItemDto;

function renderPermissions(items: PermissionCatalogItemDto[]) {
  return renderToStaticMarkup(
    React.createElement(TenantRolePermissionsTab, {
      permFilter: "",
      showSelectedOnly: false,
      selectedCount: 0,
      selectedSet: new Set<string>(),
      isReadOnly: false,
      permissionGroups: [{ category: "Members", all: items, items }],
      collapsedGroups: new Set<string>(),
      onPermFilterChange: vi.fn(),
      onToggleSelectedOnly: vi.fn(),
      onClearPermissions: vi.fn(),
      onToggleGroupCollapsed: vi.fn(),
      onSetGroup: vi.fn(),
      onTogglePermission: vi.fn(),
    })
  );
}

function renderDisplay(name: string, overrides: Record<string, unknown> = {}) {
  const props = {
    effectiveDraft: { name, key: "", scopeType: "tenant", permissions: [] },
    isCreating: true,
    isReadOnly: false,
    keyTouched: false,
    fieldErrors: {},
    catalogItems: [],
    onKeyTouched: vi.fn(),
    onDraftChange: vi.fn(),
    ...overrides,
  } as unknown as React.ComponentProps<typeof TenantRoleDisplayTab>;
  return renderToStaticMarkup(React.createElement(TenantRoleDisplayTab, props));
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(full);
    return entry.name.endsWith(".tsx") ? [full] : [];
  });
}

describe("plain wording for clients", () => {
  describe("happy paths", () => {
    it("shows a permission by its description, never by its key", () => {
      const html = renderPermissions([PERMISSION]);
      expect(html).toContain("Add members to an office");
      expect(html).not.toContain("office.member.add");
    });

    it("makes the role key from the name without showing it", () => {
      expect(renderDisplay("Operations Lead")).not.toContain("custom-role-key");
      expect(renderDisplay("Operations Lead", { isCreating: false })).not.toContain("custom-role-key");
    });

    it("keeps the old internal words out of the client screens", () => {
      const hits = ["tenant", "office-admin", "office"].flatMap((folder) =>
        sourceFiles(path.resolve("src/features", folder)).filter((file) =>
          /\b(Facility|Staffs Management|canonical permission)\b|>Staffs</.test(
            fs.readFileSync(file, "utf8")
          )
        )
      );
      expect(hits).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("asks for a short name when the role name has no Latin letters", () => {
      expect(renderDisplay("ম্যানেজার")).toContain("custom-role-key");
    });

    it("doesn't ask before a name is typed", () => {
      expect(renderDisplay("")).not.toContain("custom-role-key");
    });
  });

  describe("error cases", () => {
    it("shows the short name field when the server refuses the key", () => {
      const html = renderDisplay("Operations Lead", { fieldErrors: { key: "Already in use" } });
      expect(html).toContain("custom-role-key");
      expect(html).toContain("Already in use");
    });

    it("reads a permission without a description as words", () => {
      expect(permissionLabel({ key: "office.wallet.settle", description: "" })).toBe("Wallet: settle");
      expect(permissionLabel({ key: "office.ops.file.advance_stage" })).toBe(
        "Ops file: advance stage"
      );
      expect(permissionLabel({ key: "single" })).toBe("Single");
    });
  });
});
