import { describe, expect, it } from "vitest";
import { EMPTY_SERVER_TABLE, serverTableQuery } from "@/components/ui/use-server-table";
import { ListInvoicesQuerySchema } from "@/contracts/qrew1/invoices";
import { uuidV7 } from "@/lib/uuid-v7";
import { INVOICE_LIST } from "../OfficeInvoicesView";

const ID = uuidV7();
const clicked = (value: string) => ({ value, label: value });

describe("what the invoice list sends to Qrew", () => {
  describe("happy paths", () => {
    it("sends the file, template and status a person clicked", () => {
      const filters = { kind: clicked(ID), templateId: clicked(ID), status: clicked("draft") };
      const query = serverTableQuery(INVOICE_LIST, { ...EMPTY_SERVER_TABLE, filters });
      expect(ListInvoicesQuerySchema.parse(query)).toMatchObject({
        fileId: ID,
        templateId: ID,
        status: "draft",
      });
    });

    it("sorts each sortable column by a key the contract accepts", () => {
      for (const [key, sortKey] of Object.entries(INVOICE_LIST.sort)) {
        const sort = { key, direction: "asc" } as const;
        const query = serverTableQuery(INVOICE_LIST, { ...EMPTY_SERVER_TABLE, sort });
        expect(ListInvoicesQuerySchema.parse(query)).toMatchObject({ sort: sortKey, order: "asc" });
      }
    });
  });

  describe("edge cases", () => {
    it("leaves the order to the server, newest first, when nobody chose one", () => {
      const query = serverTableQuery(INVOICE_LIST, EMPTY_SERVER_TABLE);
      expect(ListInvoicesQuerySchema.parse(query)).toMatchObject({ sort: "created", order: "desc" });
    });
  });

  describe("error cases", () => {
    it("ignores a sort that the endpoint doesn't have", () => {
      const sort = { key: "billedTo", direction: "asc" } as const;
      expect(serverTableQuery(INVOICE_LIST, { ...EMPTY_SERVER_TABLE, sort })).toEqual({ page: 1 });
    });
  });
});
