import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  ExpenseDtoSchema,
  MAX_EXPENSE_RECEIPTS,
  MAX_RECEIPT_BYTES,
  ReceiptDtoSchema,
  ReceiptLinkDtoSchema,
  ReceiptListDtoSchema,
  ReceiptUploadDtoSchema,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const PDF = () => new Blob(["%PDF-1.7 bill"], { type: "application/pdf" });
const JPEG = () =>
  new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2])], { type: "image/jpeg" });

async function recordExpense() {
  const tenant = getStore().getTenants()[0]!;
  const office = getStore().getOfficesByTenant(tenant.id)[0]!;
  const categories = await api.office.expenseCategories.list(tenant.id, office.id);
  const expense = ExpenseDtoSchema.parse(
    await api.office.expenses.create(tenant.id, office.id, {
      categoryId: categories.items[0]!.id,
      amountMinor: 5000,
      description: "Port fee",
    })
  );
  const base = `/tenants/${tenant.id}/offices/${office.id}/expenses`;
  return { t: tenant.id, o: office.id, e: expense.id, base, path: `${base}/${expense.id}/receipts` };
}

type Target = Awaited<ReturnType<typeof recordExpense>>;

async function upload({ t, o, e }: Target, file: Blob) {
  const grant = ReceiptUploadDtoSchema.parse(
    await api.office.receipts.requestUpload(t, o, e, { contentType: file.type, bytes: file.size })
  );
  await api.office.receipts.putFile(grant.uploadUrl, file);
  return grant;
}

async function attach(target: Target, file: Blob) {
  const { storageKey } = await upload(target, file);
  const { t, o, e } = target;
  return ReceiptDtoSchema.parse(await api.office.receipts.confirm(t, o, e, { storageKey }));
}

async function expectError(
  path: string,
  init: { method?: string; body?: unknown },
  status: number,
  code: string
) {
  const response = await rawRequest(path, init);
  expect(response.status).toBe(status);
  expect(ApiErrorSchema.parse(response.body).error.code).toBe(code);
}

const askUpload = (contentType: string, bytes: number) => ({
  method: "POST",
  body: { contentType, bytes },
});

/** Leaves the current user with only these keys, as an assignment with a custom role would. */
function restrictTo(officeId: string, tenantId: string, permissions: string[]) {
  const store = getStore();
  const current = store.getCurrentUser();
  current.platformRole = "";
  store.data.tenantMembers = store.data.tenantMembers.filter((m) => m.userId !== current.id);
  store.data.officeStaff = store.data.officeStaff.filter((s) => s.userId !== current.id);
  store.getOfficeRoles(officeId, tenantId); // seeds the stored roles on first use
  store.data.roles!.office!.push({
    id: uuidV7(),
    tenantId,
    officeId,
    name: "Receipt tester",
    key: "receipt_tester",
    isSystem: false,
    permissions,
  } as never);
  store.data.officeStaff.push({
    userId: current.id,
    tenantId,
    officeId,
    officeRole: "Receipt tester",
    status: "Active",
  } as never);
}

describe("Expense receipts contract", () => {
  describe("happy paths", () => {
    it("attaches a JPEG and a PDF, lists them oldest first and links both", async () => {
      const target = await recordExpense();
      const { t, o, e } = target;
      const first = await attach(target, JPEG());
      const second = await attach(target, PDF());

      const list = ReceiptListDtoSchema.parse(await api.office.receipts.list(t, o, e));
      expect(list.items.map((r) => r.id)).toEqual([first.id, second.id]);
      for (const receipt of list.items) {
        const link = ReceiptLinkDtoSchema.parse(await api.office.receipts.link(t, o, e, receipt.id));
        expect(link.url).toMatch(/^blob:/);
      }
    });

    it("deletes a receipt, which leaves the list", async () => {
      const target = await recordExpense();
      const { t, o, e } = target;
      const receipt = await attach(target, PDF());
      await api.office.receipts.delete(t, o, e, receipt.id);
      expect((await api.office.receipts.list(t, o, e)).items).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("keeps the receipts of a voided expense readable but unchangeable", async () => {
      const target = await recordExpense();
      const { t, o, e, path } = target;
      const receipt = await attach(target, PDF());
      await api.office.expenses.void(t, o, e, { reason: "Duplicate" });

      expect((await api.office.receipts.list(t, o, e)).items).toHaveLength(1);
      await expect(api.office.receipts.link(t, o, e, receipt.id)).resolves.toBeDefined();
      const again = askUpload("application/pdf", 10);
      await expectError(`${path}/upload-url`, again, 409, "EXPENSE_VOIDED");
      await expectError(`${path}/${receipt.id}`, { method: "DELETE" }, 409, "EXPENSE_VOIDED");
    });

    it("lets someone who can only upload attach, and refuses them the list", async () => {
      const target = await recordExpense();
      const { t, o, path } = target;
      // The expense is a colleague's, so reaching it needs `read_all` too.
      restrictTo(o, t, ["office.expense.receipt.upload", "office.expense.read_all"]);
      await expect(attach(target, PDF())).resolves.toBeDefined();
      await expectError(path, {}, 403, "FORBIDDEN");
    });
  });

  describe("error cases", () => {
    it("hides a colleague's expense from an uploader who sees only their own", async () => {
      const { t, o, path } = await recordExpense();
      restrictTo(o, t, ["office.expense.receipt.upload"]);
      const ask = askUpload("application/pdf", 10);
      await expectError(`${path}/upload-url`, ask, 404, "EXPENSE_NOT_FOUND");
    });

    it("refuses a wrong type, a file over the limit and an eleventh receipt", async () => {
      const target = await recordExpense();
      const url = `${target.path}/upload-url`;
      await expectError(url, askUpload("text/plain", 10), 415, "RECEIPT_TYPE_UNSUPPORTED");
      await expectError(
        url,
        askUpload("application/pdf", MAX_RECEIPT_BYTES + 1),
        413,
        "PAYLOAD_TOO_LARGE"
      );
      for (let i = 0; i < MAX_EXPENSE_RECEIPTS; i += 1) await attach(target, PDF());
      await expectError(url, askUpload("application/pdf", 10), 409, "RECEIPT_LIMIT_REACHED");
    });

    it("refuses a key of another expense, a missing upload, wrong contents and a repeat", async () => {
      const target = await recordExpense();
      const { t, o, e, path } = target;
      const confirm = (storageKey: string) => ({ method: "POST", body: { storageKey } });

      await expectError(path, confirm("uploads/receipts/other.pdf"), 422, "RECEIPT_KEY_INVALID");

      const grant = await api.office.receipts.requestUpload(t, o, e, {
        contentType: "application/pdf",
        bytes: 4,
      });
      await expectError(path, confirm(grant.storageKey), 422, "RECEIPT_NOT_UPLOADED");

      const fake = await upload(target, new Blob(["not a pdf"], { type: "application/pdf" }));
      await expectError(path, confirm(fake.storageKey), 422, "RECEIPT_CONTENT_MISMATCH");

      const good = await upload(target, PDF());
      await api.office.receipts.confirm(t, o, e, { storageKey: good.storageKey });
      await expectError(path, confirm(good.storageKey), 409, "RECEIPT_ALREADY_ADDED");
    });

    it("answers 404 for an unknown expense or receipt, and 503 without storage", async () => {
      const target = await recordExpense();
      const { base, path } = target;
      await expectError(`${base}/${uuidV7()}/receipts`, {}, 404, "EXPENSE_NOT_FOUND");
      await expectError(`${path}/${uuidV7()}/link`, {}, 404, "RECEIPT_NOT_FOUND");

      setMockControls({ receiptsOff: true });
      await expectError(path, {}, 503, "RECEIPTS_NOT_CONFIGURED");
    });

    it("refuses a PUT whose size differs from the one announced", async () => {
      const { t, o, e } = await recordExpense();
      const grant = await api.office.receipts.requestUpload(t, o, e, {
        contentType: "application/pdf",
        bytes: 1,
      });
      await expect(api.office.receipts.putFile(grant.uploadUrl, PDF())).rejects.toBeInstanceOf(
        ApiError
      );
    });
  });
});
