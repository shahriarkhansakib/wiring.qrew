import {
  getSharedDataStore,
  notifyDataStoreChanged,
} from "@/components/providers/StoreProvider";
import type { DataStore } from "@/lib/data-store";

/**
 * The mock backend's database: the same DataStore the old-store screens use, so seed data,
 * localStorage persistence and unmigrated screens all stay in step with the API.
 * Tests swap in an in-memory store with `setMockDb()`.
 */
let override: DataStore | null = null;

export function setMockDb(store: DataStore | null): void {
  override = store;
}

export function getMockDb(): DataStore {
  return override ?? getSharedDataStore();
}

/** Handlers call this after a write so old-store screens re-render (and queries refresh). */
export function notifyMockDbChanged(): void {
  if (!override) notifyDataStoreChanged();
}
