import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it } from "vitest";
import { officeKeys, queryKeys } from "@/api";
import { bindQueryCacheToDataStore } from "../api-store-sync";
import { notifyDataStoreChanged } from "../StoreProvider";

function clientWithCachedQueries() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.platform.tenants.list(), []);
  queryClient.setQueryData(queryKeys.platform.tenants.offices("t1"), []);
  queryClient.setQueryData(queryKeys.account.tenants.list(), []);
  queryClient.setQueryData(["profile", "me"], {});
  return queryClient;
}

function isInvalidated(queryClient: QueryClient, queryKey: readonly unknown[]): boolean {
  return queryClient.getQueryState(queryKey)?.isInvalidated ?? false;
}

let unbind: () => void = () => {};

afterEach(() => {
  unbind();
});

describe("bindQueryCacheToDataStore", () => {
  describe("happy paths", () => {
    it("invalidates platform and account queries when DataStore changes in mock mode", () => {
      const queryClient = clientWithCachedQueries();
      unbind = bindQueryCacheToDataStore(queryClient, { mode: "mock" });

      notifyDataStoreChanged();

      expect(isInvalidated(queryClient, queryKeys.platform.tenants.list())).toBe(true);
      expect(isInvalidated(queryClient, queryKeys.platform.tenants.offices("t1"))).toBe(true);
      expect(isInvalidated(queryClient, queryKeys.account.tenants.list())).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("drops what the previous persona saw of an office, and only on a switch", () => {
      const queryClient = new QueryClient();
      const wallets = officeKeys.wallets.list("t1", "o1", { page: 1, pageSize: 25 });
      queryClient.setQueryData(wallets, { items: ["a colleague's wallet"] });
      let userId = "supervisor";
      unbind = bindQueryCacheToDataStore(queryClient, {
        mode: "mock",
        currentUserId: () => userId,
      });

      notifyDataStoreChanged();
      expect(queryClient.getQueryData(wallets)).toBeDefined();

      userId = "staff";
      notifyDataStoreChanged();
      expect(queryClient.getQueryData(wallets)).toBeUndefined();
    });

    it("leaves queries outside platform and account alone", () => {
      const queryClient = clientWithCachedQueries();
      unbind = bindQueryCacheToDataStore(queryClient, { mode: "mock" });

      notifyDataStoreChanged();

      expect(isInvalidated(queryClient, ["profile", "me"])).toBe(false);
    });

    it("binds nothing in http mode, where the real API owns the data", () => {
      const queryClient = clientWithCachedQueries();
      unbind = bindQueryCacheToDataStore(queryClient, { mode: "http" });

      notifyDataStoreChanged();

      expect(isInvalidated(queryClient, queryKeys.platform.tenants.list())).toBe(false);
    });
  });

  describe("error cases", () => {
    it("stops invalidating once unsubscribed", () => {
      const queryClient = clientWithCachedQueries();
      bindQueryCacheToDataStore(queryClient, { mode: "mock" })();

      notifyDataStoreChanged();

      expect(isInvalidated(queryClient, queryKeys.platform.tenants.list())).toBe(false);
    });
  });
});
