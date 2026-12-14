import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { queryKeys } from "@/api/query-keys";
import type { CustomerDetailDto, OrderDto } from "@/contracts";
import { CustomerDetailDrawer } from "../CustomerDetailDrawer";

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000002";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000003";
const CUSTOMER_ID = "0195a1b2-3c4d-7e8f-9a0b-000000000004";

const CUSTOMER = {
  id: CUSTOMER_ID,
  name: "Rahim",
  phone: null,
  email: null,
  fields: {},
  status: "active",
  archivedAt: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  orderCount: 1,
  totalSpentMinor: 5000,
} as unknown as CustomerDetailDto;

const ORDER = {
  id: "0195a1b2-3c4d-7e8f-9a0b-000000000005",
  customerId: CUSTOMER_ID,
  number: 1001,
  status: "confirmed",
  totalMinor: 5000,
  currency: "BDT",
  createdAt: "2026-11-20T06:00:00.000Z",
} as unknown as OrderDto;

const ORDERS_KEY = queryKeys.commerce.orders(TENANT_ID, OFFICE_ID, {
  customerId: CUSTOMER_ID,
  pageSize: 5,
});

function client() {
  // Without this an errored query renders as "loading again" on mount.
  const qc = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  qc.setQueryData(queryKeys.commerce.customerDetail(TENANT_ID, OFFICE_ID, CUSTOMER_ID), CUSTOMER);
  return qc;
}

function render(qc: QueryClient) {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(CustomerDetailDrawer, {
        open: true,
        tenantId: TENANT_ID,
        officeId: OFFICE_ID,
        customerId: CUSTOMER_ID,
        currency: "BDT",
        customerFields: [],
        customerFieldsUnavailable: false,
        onClose: () => {},
        onEdit: () => {},
        onArchive: () => {},
      })
    )
  );
}

describe("customer drawer recent orders", () => {
  describe("happy paths", () => {
    it("lists the customer's orders from the commerce orders query", () => {
      const qc = client();
      qc.setQueryData(ORDERS_KEY, { items: [ORDER] });
      const html = render(qc);
      expect(html).toContain("#1001");
      expect(html).toContain("Confirmed");
    });
  });

  describe("edge cases", () => {
    it("shows the empty state for a customer with no orders", () => {
      const qc = client();
      qc.setQueryData(ORDERS_KEY, { items: [] });
      expect(render(qc)).toContain("No recent orders");
    });
  });

  describe("error cases", () => {
    it("says recent orders are unavailable and keeps the customer", async () => {
      const qc = client();
      await qc.prefetchQuery({
        queryKey: ORDERS_KEY,
        queryFn: () => Promise.reject(new Error("forbidden")),
        retry: false,
      });
      const html = render(qc);
      expect(html).toContain("Recent orders unavailable");
      expect(html).toContain("Rahim");
      expect(html).not.toContain("No recent orders");
    });
  });
});
