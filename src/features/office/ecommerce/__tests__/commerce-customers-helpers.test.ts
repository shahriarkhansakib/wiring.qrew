import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type { AccessSnapshotDto, CustomerDto, EcommerceOrderDto } from "@/contracts";
import { can } from "@/lib/access";
import {
  buildCreateCustomerPayload,
  buildUpdateCustomerPayload,
  filterCustomerRecentOrders,
  formatCustomerCustomFieldValue,
  getCustomerActionAccess,
} from "../commerce-customers-helpers";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { CustomerEditorModal } from "../modals/CustomerEditorModal";

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000002";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000003";
const CUSTOMER_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000010";

function makeSnapshot(permissions: string[]): AccessSnapshotDto {
  return {
    catalogVersion: "1.0.0",
    subject: {
      userId: "0195a1b2-3c4d-7e8f-9a0b-000000000099",
      email: "staff@qrew.demo",
      name: "Staff",
    },
    grants: [{ scope: { type: "office", tenantId: TENANT_ID, officeId: OFFICE_ID }, permissions }],
    entitlements: [{ tenantId: TENANT_ID, officeId: OFFICE_ID, modules: ["commerce"] }],
    issuedAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2099-01-01T00:00:00.000Z",
  };
}

describe("Commerce customers helpers", () => {
  describe("happy paths", () => {
    it("builds create/update payloads with custom district and sorts recent orders", () => {
      const createPayload = buildCreateCustomerPayload({
        name: "  Nadia Rahman  ",
        phone: " +880 1711-220144 ",
        email: " nadia@example.com ",
        fields: { district: "Chittagong" },
      });
      expect(createPayload).toEqual({
        name: "Nadia Rahman",
        phone: "+880 1711-220144",
        email: "nadia@example.com",
        fields: { district: "Chittagong" },
      });

      const orders = [
        {
          id: "1",
          customerId: CUSTOMER_ID,
          createdAt: "2026-11-20T06:00:00.000Z",
        },
        {
          id: "2",
          customerId: "other",
          createdAt: "2026-11-26T06:00:00.000Z",
        },
        {
          id: "3",
          customerId: CUSTOMER_ID,
          createdAt: "2026-11-25T06:00:00.000Z",
        },
      ] as unknown as EcommerceOrderDto[];

      const recent = filterCustomerRecentOrders(orders, CUSTOMER_ID, 5);
      expect(recent.map((o) => o.id)).toEqual(["3", "1"]);
      expect(formatCustomerCustomFieldValue("Dhaka", { type: "text" })).toBe("Dhaka");
    });

    it("gates actions with office.crm.contact.* keys", () => {
      const scope = { type: "office" as const, tenantId: TENANT_ID, officeId: OFFICE_ID };
      const readOnlySnap = makeSnapshot(["office.crm.contact.read"]);

      expect(can(readOnlySnap, "office.crm.contact.read", scope).allowed).toBe(true);
      expect(can(readOnlySnap, "office.crm.contact.create", scope).allowed).toBe(false);
      expect(can(readOnlySnap, "office.crm.contact.update", scope).allowed).toBe(false);
      expect(can(readOnlySnap, "office.crm.contact.archive", scope).allowed).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("sends null for blank phone and email on create and update", () => {
      expect(
        buildCreateCustomerPayload({ name: "Walk-in", phone: "  ", email: "", fields: {} })
      ).toEqual({ name: "Walk-in", phone: null, email: null, fields: {} });

      expect(
        buildUpdateCustomerPayload({ name: "Walk-in", phone: "", email: "  ", fields: {} })
      ).toEqual({ name: "Walk-in", phone: null, email: null, fields: {} });

      expect(formatCustomerCustomFieldValue(null, { type: "text" })).toBe("—");
      expect(formatCustomerCustomFieldValue(true, { type: "checkbox" })).toBe("Yes");
    });
  });

  describe("error cases", () => {
    it("maps 409 duplicate phone and 422 custom-field errors onto the right inputs", () => {
      const phoneConflict = new ApiError({
        status: 409,
        code: "CUSTOMER_PHONE_TAKEN",
        message: "Phone taken",
        details: [{ field: "phone", message: "An active customer of this office already has that phone number" }],
      });
      expect(
        mapCommerceApiErrors(phoneConflict, "Fallback", {
          renderedFields: ["phone", "fields.*"],
        })
      ).toEqual({
        formError: null,
        fieldErrors: {
          phone: "An active customer of this office already has that phone number",
        },
        isUnauthorized: false,
      });

      const customFieldErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid field",
        details: [{ field: "fields.district", message: "District is required" }],
      });
      expect(
        mapCommerceApiErrors(customFieldErr, "Fallback", {
          renderedFields: ["phone", "fields.*"],
        })
      ).toEqual({
        formError: null,
        fieldErrors: { "fields.district": "District is required" },
        isUnauthorized: false,
      });
    });

    it("marks archived customers read-only and renders CustomerEditorModal without a save button", () => {
      const access = getCustomerActionAccess({
        status: "archived",
        canUpdatePerm: true,
        canArchivePerm: true,
      });
      expect(access).toEqual({
        isArchived: true,
        isReadOnly: true,
        canEdit: false,
        canArchive: false,
      });

      const archivedCustomer: CustomerDto = {
        id: CUSTOMER_ID,
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        name: "Archived Buyer",
        phone: "+8801711000000",
        email: null,
        fields: { district: "Dhaka" },
        status: "archived",
        archivedAt: "2026-12-01T00:00:00.000Z",
        createdAt: "2026-11-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      };

      const qc = new QueryClient();
      const html = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: qc },
          React.createElement(
            UiFeedbackProvider,
            null,
            React.createElement(CustomerEditorModal, {
              open: true,
              tenantId: TENANT_ID,
              officeId: OFFICE_ID,
              customer: archivedCustomer,
              customerFieldsUnavailable: false,
              customerFields: [],
              onClose: () => {},
            })
          )
        )
      );

      expect(html).toContain("Archived customer");
      expect(html).not.toContain("Save customer");
      expect(html).toContain("disabled");
    });
  });
});
