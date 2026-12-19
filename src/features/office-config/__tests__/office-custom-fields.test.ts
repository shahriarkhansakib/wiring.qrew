import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApiError, queryKeys } from "@/api";
import { AccessProvider } from "@/components/providers/AccessProvider";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { AccessScope, AccessSnapshotDto, FieldDefinitionDto, PermissionKey } from "@/contracts";
import { can as evaluateCan, type CanOptions } from "@/lib/access";
import { OfficeCustomFieldModal } from "../OfficeCustomFieldModal";
import { OfficeCustomFieldsView } from "../OfficeCustomFieldsView";
import { mapCustomFieldApiError, slugifyCustomFieldKey } from "../office-custom-fields-helpers";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";

let activeSnapshot: AccessSnapshotDto | null = null;

vi.mock("@/components/providers/AccessProvider", () => ({
  AccessProvider: ({ children }: { children: React.ReactNode }) => children,
  useCan: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
    evaluateCan(activeSnapshot, permission, scope, undefined, options),
  Can: ({
    permission,
    scope,
    children,
    fallback = null,
  }: {
    permission: PermissionKey;
    scope: AccessScope;
    children?: React.ReactNode;
    fallback?: React.ReactNode;
  }) =>
    evaluateCan(activeSnapshot, permission, scope).allowed ? children : fallback,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/office-config/demo/dhaka/fields",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

function makeAccessSnapshot(
  tenantId: string,
  officeId: string,
  permissions: readonly PermissionKey[]
): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.0.0",
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60_000).toISOString(),
    subject: {
      userId: "019a0000-0000-7000-8000-000000000009",
      email: "admin@qrew.io",
      name: "Admin",
    },
    grants: [
      {
        scope: { type: "office", tenantId, officeId },
        permissions: [...permissions],
      },
    ],
    entitlements: [{ tenantId, officeId, modules: ["custom_fields"] }],
  };
}

function renderWithProviders(
  node: React.ReactElement,
  permissions: readonly PermissionKey[],
  seedFields?: readonly FieldDefinitionDto[]
): string {
  activeSnapshot = makeAccessSnapshot(TENANT_ID, OFFICE_ID, permissions);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  if (seedFields) {
    qc.setQueryData(
      queryKeys.commerce.fieldDefinitions(TENANT_ID, OFFICE_ID, "product"),
      seedFields
    );
  }
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(
        AccessProvider,
        null,
        React.createElement(UiFeedbackProvider, null, node)
      )
    )
  );
}

describe("OfficeCustomFieldsView & helpers", () => {
  describe("happy paths", () => {
    it("renders Products/Variants/Customers tabs, active fields, action buttons, and Live Form Preview", () => {
      const seeded: FieldDefinitionDto[] = [
        {
          id: "019a0000-0000-7000-8000-000000000011",
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          entity: "product",
          key: "fabric",
          label: "Fabric",
          type: "select",
          required: true,
          options: ["Cotton", "Linen", "Silk"],
          sortOrder: 10,
          retiredAt: null,
          createdAt: "2026-03-01T10:00:00.000Z",
          updatedAt: "2026-03-01T10:00:00.000Z",
        },
      ];

      const html = renderWithProviders(
        React.createElement(OfficeCustomFieldsView, { tenantId: TENANT_ID, officeId: OFFICE_ID }),
        [
          "office.custom_field.read",
          "office.custom_field.create",
          "office.custom_field.update",
          "office.custom_field.retire",
        ],
        seeded
      );

      expect(html).toContain("Products");
      expect(html).toContain("Variants");
      expect(html).toContain("Customers");
      expect(html).toContain("Add Field");
      expect(html).toContain("Fabric");
      expect(html).toContain("Cotton, Linen, Silk");
      expect(html).toContain("Live Form Preview");
      expect(html).toContain("Select Fabric");
      expect(html).toContain("Edit Fabric");
      expect(html).toContain("Retire Fabric");
    });

    it("locks key and type in Edit modal while keeping Create modal editable", () => {
      const existingField: FieldDefinitionDto = {
        id: "019a0000-0000-7000-8000-000000000011",
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        entity: "product",
        key: "fabric",
        label: "Fabric",
        type: "select",
        required: true,
        options: ["Cotton", "Linen", "Silk"],
        sortOrder: 30,
        retiredAt: null,
        createdAt: "2026-03-01T10:00:00.000Z",
        updatedAt: "2026-03-01T10:00:00.000Z",
      };

      const createHtml = renderWithProviders(
        React.createElement(OfficeCustomFieldModal, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          entity: "product",
          nextSortOrder: 40,
          onClose: () => {},
        }),
        ["office.custom_field.create"]
      );
      expect(createHtml).toContain("Create Field");
      expect(createHtml).not.toContain("Key (locked)");

      const editHtml = renderWithProviders(
        React.createElement(OfficeCustomFieldModal, {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          entity: "product",
          existingField,
          nextSortOrder: 40,
          onClose: () => {},
        }),
        ["office.custom_field.update"]
      );
      expect(editHtml).toContain("Key (locked)");
      expect(editHtml).toContain("Type (locked)");
      expect(editHtml).not.toContain("Create Field");
      expect(editHtml).toContain("Save Changes");
    });
  });

  describe("edge cases", () => {
    it("slugifies labels into valid custom field keys and renders empty state when no active fields exist", () => {
      expect(slugifyCustomFieldKey("Fabric")).toBe("fabric");
      expect(slugifyCustomFieldKey("Care Level #1!")).toBe("care_level_1");
      expect(slugifyCustomFieldKey("123_leading_digits")).toBe("leading_digits");

      const emptyHtml = renderWithProviders(
        React.createElement(OfficeCustomFieldsView, { tenantId: TENANT_ID, officeId: OFFICE_ID }),
        ["office.custom_field.read", "office.custom_field.create"],
        []
      );
      expect(emptyHtml).toContain("No custom fields defined");
    });
  });

  describe("error cases", () => {
    it("maps 409 DUPLICATE_KEY onto the key field", () => {
      const err = new ApiError({
        status: 409,
        code: "DUPLICATE_KEY",
        message: 'Key "fabric" is already in use',
        details: [{ field: "key", message: 'Key "fabric" is already in use' }],
      });

      const mapped = mapCustomFieldApiError(err, "Fallback");
      expect(mapped.formError).toBeNull();
      expect(mapped.fieldErrors.key).toMatch(/already in use/i);
    });

    it("gates screen and actions on office.custom_field.* permissions", () => {
      const deniedHtml = renderWithProviders(
        React.createElement(OfficeCustomFieldsView, { tenantId: TENANT_ID, officeId: OFFICE_ID }),
        []
      );
      expect(deniedHtml).toContain("Access denied");
      expect(deniedHtml).not.toContain("Add Field");

      const readOnlyHtml = renderWithProviders(
        React.createElement(OfficeCustomFieldsView, { tenantId: TENANT_ID, officeId: OFFICE_ID }),
        ["office.custom_field.read"],
        [
          {
            id: "019a0000-0000-7000-8000-000000000012",
            tenantId: TENANT_ID,
            officeId: OFFICE_ID,
            entity: "product",
            key: "brand",
            label: "Brand",
            type: "text",
            required: false,
            options: [],
            sortOrder: 10,
            retiredAt: null,
            createdAt: "2026-03-01T10:00:00.000Z",
            updatedAt: "2026-03-01T10:00:00.000Z",
          },
        ]
      );
      expect(readOnlyHtml).toContain("Brand");
      expect(readOnlyHtml).not.toContain("Add Field");
      expect(readOnlyHtml).not.toContain("Edit Brand");
      expect(readOnlyHtml).not.toContain("Retire Brand");
    });
  });
});
