import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { setApiBaseUrl } from "@/api/config";
import { DataStore, type QrewRepository } from "@/lib/data-store";
import { DEFAULT_DATA } from "@/lib/seed-data";
import type { PlatformStateData } from "@/lib/types";
import { setMockDb } from "../db";
import { setMockControls } from "../inject";
import { server } from "../node";

export const TEST_API_BASE_URL = "http://localhost/api/v1";

class MemoryRepository implements QrewRepository {
  private state: PlatformStateData = structuredClone(DEFAULT_DATA);

  loadSync(): PlatformStateData {
    return structuredClone(this.state);
  }

  saveSync(data: PlatformStateData): void {
    this.state = structuredClone(data);
  }

  resetSync(): PlatformStateData {
    this.state = structuredClone(DEFAULT_DATA);
    return this.loadSync();
  }

  async loadAsync(): Promise<PlatformStateData> {
    return this.loadSync();
  }

  async saveAsync(data: PlatformStateData): Promise<void> {
    this.saveSync(data);
  }
}

export function createMemoryStore(): DataStore {
  return new DataStore(new MemoryRepository(), DEFAULT_DATA);
}

/**
 * Starts the MSW Node server for the file and gives every test a fresh in-memory DataStore,
 * no injected delay or error, and an absolute API base URL. Returns a getter for the store.
 */
export function setupMockApi(): () => DataStore {
  let store = createMemoryStore();

  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  beforeEach(() => {
    store = createMemoryStore();
    setMockDb(store);
    setMockControls(null);
    setApiBaseUrl(TEST_API_BASE_URL);
  });

  afterEach(() => {
    server.resetHandlers();
    setMockControls(null);
    setMockDb(null);
    setApiBaseUrl(null);
  });

  afterAll(() => {
    server.close();
  });

  return () => store;
}

/** Raw request to the mock API, for checking status codes and bodies against contracts. */
export async function rawRequest(
  path: string,
  init: { method?: string; body?: unknown; rawBody?: string } = {}
): Promise<{ status: number; body: unknown }> {
  const payload = init.rawBody ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined);
  const response = await fetch(`${TEST_API_BASE_URL}${path}`, {
    method: init.method ?? "GET",
    headers: payload !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: payload,
  });
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as unknown) : undefined };
}
