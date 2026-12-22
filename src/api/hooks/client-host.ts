"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { extractTenantSlugFromPathname } from "@/lib/auth-redirect";
import { isQrewOwnHost, type ClientHost } from "@/lib/client-host";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

const subscribeNoop = () => () => {};
const readHostname = () => window.location.hostname;
const readServerHostname = () => null;

/** The address the app is open on, and on a client address its tenant and brand. */
export function useClientHost(): ClientHost {
  const hostname = useSyncExternalStore(subscribeNoop, readHostname, readServerHostname);
  const lookUp = hostname !== null && !isQrewOwnHost(hostname);
  const { data, isError } = useQuery({
    queryKey: queryKeys.auth.publicHost(hostname ?? ""),
    queryFn: ({ signal }) => api.auth.lookupPublicHost(hostname ?? "", signal),
    enabled: lookUp,
    staleTime: 60_000,
  });

  return useMemo<ClientHost>(() => {
    if (hostname === null) return { kind: "pending" };
    if (!lookUp) return { kind: "qrew" };
    if (data) return { kind: "client", tenantSlug: data.tenantSlug, brand: data.brand };
    return { kind: isError ? "unknown" : "pending" };
  }, [hostname, lookUp, data, isError]);
}

/**
 * Calls `run` with the company to sign in to from `pathname`. A client address has no universal
 * sign-in, so when neither the session nor the path names a company, the address is looked up.
 * Everywhere else `run` is called at once.
 */
export function withClientTenantSlug(
  pathname: string,
  known: string | null | undefined,
  run: (tenantSlug: string | null) => void,
): void {
  const hostname = typeof window === "undefined" ? "" : (window.location?.hostname ?? "");
  if (known || isQrewOwnHost(hostname) || extractTenantSlugFromPathname(pathname)) {
    run(known ?? null);
    return;
  }
  void api.auth.lookupPublicHost(hostname).then(
    (host) => run(host.tenantSlug),
    () => run(null),
  );
}
