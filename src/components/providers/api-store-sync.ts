import type { QueryClient } from "@tanstack/react-query";
import { API_MODE, queryKeys, type ApiMode } from "@/api";
import { subscribeToDataStore } from "./StoreProvider";

/**
 * Keeps the API query cache in step with the old store (#16, amendment 9). In mock mode the
 * API reads the same DataStore as the unmigrated screens, so every DataStore change (an
 * old-store modal, a mock write, another tab) invalidates platform and account queries.
 * In http mode the real API owns the data, so nothing is bound.
 *
 * Returns the unsubscribe function.
 */
export function bindQueryCacheToDataStore(
  queryClient: QueryClient,
  options: { mode?: ApiMode; subscribe?: (listener: () => void) => () => void } = {}
): () => void {
  const { mode = API_MODE, subscribe = subscribeToDataStore } = options;
  if (mode !== "mock") return () => {};
  return subscribe(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.member.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.superAdmin.all });
    void queryClient.invalidateQueries({ queryKey: ["profile", "detail"] });
    void queryClient.invalidateQueries({ queryKey: ["profile", "appearance"] });
  });
}
