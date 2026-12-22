"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { isQrewHost, normalizeHost, type ClientHost } from "@/lib/client-host";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

const subscribeNoop = () => () => {};
const readHostname = () => normalizeHost(window.location.hostname);
const readServerHostname = () => null;

/** The address the app is open on, and on a client address its tenant and brand. */
export function useClientHost(): ClientHost {
  const hostname = useSyncExternalStore(subscribeNoop, readHostname, readServerHostname);
  const lookUp = hostname !== null && !isQrewHost(hostname);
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
