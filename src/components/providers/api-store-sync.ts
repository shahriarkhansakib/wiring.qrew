import type { QueryClient } from "@tanstack/react-query";
import { API_MODE, queryKeys, type ApiMode } from "@/api";
import { getSharedDataStore, subscribeToDataStore } from "./StoreProvider";

/**
 * Keeps the API query cache in step with the old store (#16, amendment 9). In mock mode the
 * API reads the same DataStore as the unmigrated screens, so every DataStore change (an
 * old-store modal, a mock write, another tab) invalidates platform and account queries.
 * Another demo persona sees other records under the same keys, so a switch also drops everything
 * cached for tenants and offices.
 * In http mode the real API owns the data, so nothing is bound.
 *
 * Returns the unsubscribe function.
 */
export function bindQueryCacheToDataStore(
  queryClient: QueryClient,
  options: {
    mode?: ApiMode;
    subscribe?: (listener: () => void) => () => void;
    currentUserId?: () => string;
  } = {}
): () => void {
  const {
    mode = API_MODE,
    subscribe = subscribeToDataStore,
    currentUserId = () => getSharedDataStore().getCurrentUser().id,
  } = options;
  if (mode !== "mock") return () => {};
  let persona = currentUserId();
  return subscribe(() => {
    const next = currentUserId();
    if (next !== persona) {
      persona = next;
      void queryClient.resetQueries({ queryKey: ["tenants"] });
      void queryClient.resetQueries({ queryKey: ["offices"] });
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.member.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.superAdmin.all });
    void queryClient.invalidateQueries({ queryKey: ["profile", "detail"] });
    void queryClient.invalidateQueries({ queryKey: ["profile", "appearance"] });
  });
}
