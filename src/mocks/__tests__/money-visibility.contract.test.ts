import { describe, expect, it } from "vitest";
import { api } from "@/api";
import { ApiErrorSchema, type WalletsControls } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildAccessSnapshot } from "../handlers/access";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const TENANT = SEED_IDS.tenant.sst;
const OFFICE = SEED_IDS.office.chittagong;
const BASE = `/tenants/${TENANT}/offices/${OFFICE}`;
const CONFIG = `${BASE}/modules/wallets/config`;
const READ_ALL = ["office.wallet.read_all", "office.expense.read_all", "office.requisition.read_all"];
const { office } = api;

type Person = "rafiq" | "jack" | "nusrat" | "sakib";
/** Rafiq owns the office, Jack supervises it (sees everyone), Nusrat is staff, Sakib is the platform. */
const signInAs = (person: Person) => getStore().setCurrentUser(SEED_IDS.user[person]);

async function setControls(controls: WalletsControls) {
  signInAs("sakib");
  const { body } = await rawRequest(`/platform${CONFIG}`);
  const { version } = body as { version: number };
  const saved = await rawRequest(`/platform${CONFIG}`, {
    method: "PUT",
    body: { expectedVersion: version, config: { controls } },
  });
  expect(saved.status).toBe(200);
}

/** A requisition and an expense in the person's own wallet. */
async function spend(person: Person) {
  signInAs(person);
  const requisition = await office.requisitions.create(TENANT, OFFICE, {
    purpose: "Trip",
    amountMinor: 1000,
  });
  const category = (await office.expenseCategories.list(TENANT, OFFICE)).items[0]!;
  const expense = await office.expenses.create(TENANT, OFFICE, {
    categoryId: category.id,
    amountMinor: 500,
    description: "Diesel",
  });
  return { requisition, expense, walletId: expense.walletId };
}

async function counts() {
  const [wallets, expenses, requisitions] = await Promise.all([
    office.wallets.list(TENANT, OFFICE),
    office.expenses.list(TENANT, OFFICE),
    office.requisitions.list(TENANT, OFFICE),
  ]);
  return [wallets, expenses, requisitions].map((page) => page.meta.totalItems);
}

function readAllKeys() {
  const grant = buildAccessSnapshot(getStore()).grants.find(
    ({ scope }) => scope.type === "office" && scope.officeId === OFFICE
  );
  return READ_ALL.filter((key) => grant?.permissions.includes(key));
}

/** Status, code and message: all an answer says apart from its request id. */
async function answer(method: string, path: string, body?: unknown) {
  const response = await rawRequest(`${BASE}${path}`, { method, body });
  const { error } = ApiErrorSchema.parse(response.body);
  return { status: response.status, code: error.code, message: error.message };
}

describe("who sees whose money in the mock", () => {
  describe("happy paths", () => {
    it("shows staff only their own wallet, expenses and requisitions", async () => {
      await spend("jack");
      const own = await spend("nusrat");

      expect(await counts()).toEqual([1, 1, 1]);
      const { items } = await office.wallets.list(TENANT, OFFICE);
      expect(items[0]).toMatchObject({ id: own.walletId, ownerMembershipId: SEED_IDS.user.nusrat });
      const statement = await office.wallets.statement(TENANT, OFFICE, own.walletId);
      expect(statement.items[0]?.kind).toBe("expense");
    });

    it("shows a supervisor with the read_all keys everyone's", async () => {
      await spend("nusrat");
      signInAs("jack");
      const [wallets, expenses, requisitions] = await counts();
      expect(wallets).toBeGreaterThan(1);
      expect(expenses).toBe(1);
      expect(requisitions).toBeGreaterThanOrEqual(1);
    });

    it("flags a self-approval and an approval above the request while the switches are on", async () => {
      await setControls({ flagSelfApproval: true, flagApprovalAboveRequest: true });
      const { requisition } = await spend("jack");
      const approved = await office.requisitions.approve(TENANT, OFFICE, requisition.id, {
        approvedAmountMinor: 1500,
      });
      expect(approved).toMatchObject({ decidedByRequester: true, approvedAboveRequest: true });
      const other = (await spend("nusrat")).requisition;
      expect(other).toMatchObject({ decidedByRequester: false, approvedAboveRequest: false });
    });
  });

  describe("edge cases", () => {
    it("own money only: the supervisor sees their own, the owner everyone's, approvers all requests", async () => {
      await spend("nusrat");
      await spend("jack");
      expect(readAllKeys()).toEqual(READ_ALL);

      await setControls({ ownMoneyOnly: true });

      signInAs("jack");
      expect(readAllKeys()).toEqual(["office.requisition.read_all"]);
      const [wallets, expenses, requisitions] = await counts();
      expect([wallets, expenses]).toEqual([1, 1]);
      expect(requisitions).toBeGreaterThanOrEqual(2);
      signInAs("rafiq");
      expect(readAllKeys()).toEqual(READ_ALL);
      expect((await counts())[1]).toBe(2);
    });

    it("leaves the flags out while the switches are off", async () => {
      const { requisition } = await spend("jack");
      const approved = await office.requisitions.approve(TENANT, OFFICE, requisition.id, {
        approvedAmountMinor: 1500,
      });
      expect(approved).not.toHaveProperty("decidedByRequester");
      expect(approved).not.toHaveProperty("approvedAboveRequest");
    });

    it("gives someone who joined the office later no colleague's wallet", async () => {
      await spend("jack");
      const store = getStore();
      const newcomer = SEED_IDS.user.fahim;
      const [assignment] = store.data.officeStaff;
      store.data.officeStaff.push({
        ...assignment!,
        id: "019a0000-0000-7000-8000-00000000beef",
        userId: newcomer,
        tenantId: TENANT,
        officeId: OFFICE,
        officeRole: "Office Staff",
      });
      store.setCurrentUser(newcomer);
      expect(await counts()).toEqual([0, 0, 0]);
      const asked = await office.requisitions.create(TENANT, OFFICE, {
        purpose: "First",
        amountMinor: 100,
      });
      expect(asked.requestedBy).toBe(newcomer);
      expect(await counts()).toEqual([1, 0, 1]);
    });

    it("keeps the switches when a save leaves them out", async () => {
      await setControls({ ownMoneyOnly: true });
      for (const path of [`/platform${CONFIG}`, CONFIG]) {
        const { version } = (await rawRequest(path)).body as { version: number };
        const { status, body } = await rawRequest(path, {
          method: "PUT",
          body: { expectedVersion: version, config: { labels: { nav: "Cash" } } },
        });
        expect(status).toBe(200);
        expect(body).toMatchObject({ config: { controls: { ownMoneyOnly: true } } });
      }
    });
  });

  describe("error cases", () => {
    it("answers a colleague's record like an unknown id", async () => {
      const { walletId, expense } = await spend("jack");
      const unknown = "019a0000-0000-7000-8000-00000000dead";
      signInAs("nusrat");
      const routes = (wallet: string, spent: string): [string, string, unknown?][] => [
        ["GET", `/wallets/${wallet}`],
        ["GET", `/wallets/${wallet}/statement`],
        ["POST", `/wallets/${wallet}/settlements`, { kind: "return", amountMinor: 1 }],
        ["POST", `/wallets/${wallet}/adjustments`, { amountMinor: 1, reason: "x" }],
        ["POST", "/requisitions", { walletId: wallet, amountMinor: 1, purpose: "x" }],
        ["POST", `/expenses/${spent}/void`, { reason: "x" }],
      ];
      const missing = routes(unknown, unknown);
      for (const [index, [method, path, body]] of routes(walletId, expense.id).entries()) {
        const colleague = await answer(method, path, body);
        expect(colleague.status, path).toBe(404);
        expect(colleague).toEqual(await answer(...missing[index]!));
      }
    });

    it("refuses a switch change from the client-side configure route", async () => {
      await setControls({ ownMoneyOnly: true });
      signInAs("rafiq");
      const { version } = (await rawRequest(CONFIG)).body as { version: number };
      const { status, body } = await rawRequest(CONFIG, {
        method: "PUT",
        body: { expectedVersion: version, config: { controls: { ownMoneyOnly: false } } },
      });
      expect(status).toBe(403);
      expect(body).toMatchObject({ error: { code: "SETTING_PLATFORM_ONLY" } });
    });
  });
});
