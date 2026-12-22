"use client";

import { createContext, useContext } from "react";
import type { SetupScope } from "./office-path";

export type { SetupScope } from "./office-path";

const SetupScopeContext = createContext<SetupScope>("office");

/**
 * Makes the office setup hooks under it call the platform routes, so the office screens are reused
 * as they are. A modal rendered outside the tree needs the provider again.
 */
export const SetupScopeProvider = SetupScopeContext.Provider;

export function useSetupScope(): SetupScope {
  return useContext(SetupScopeContext);
}

/**
 * Platform answers get their own cache entries. The first segment is not `platform`, which the mock
 * refetches on every write and would pull the draft from under an open editor.
 */
export function setupQueryKey<K extends readonly unknown[]>(scope: SetupScope, key: K) {
  return scope === "platform" ? (["platform-setup", ...key] as const) : key;
}
