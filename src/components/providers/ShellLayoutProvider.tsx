"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { parseRouteFromPathname } from "@/lib/routes";
import type { DensityMode, WorkspaceId } from "@/lib/types";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const DENSITY_STORAGE_KEY = "qrew_ui_density";
const densityListeners = new Set<() => void>();

function readDensityClient(): DensityMode {
  if (typeof window === "undefined") return "comfortable";
  try {
    return window.localStorage.getItem(DENSITY_STORAGE_KEY) === "compact"
      ? "compact"
      : "comfortable";
  } catch {
    return "comfortable";
  }
}

function subscribeDensity(listener: () => void): () => void {
  densityListeners.add(listener);
  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === DENSITY_STORAGE_KEY) {
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      densityListeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }
  return () => {
    densityListeners.delete(listener);
  };
}

export interface ShellLayoutContextValue {
  density: DensityMode;
  setDensity: (density: DensityMode) => void;
  activeWorkspace: WorkspaceId;
  isLandingMode: boolean;
  isProfileMode: boolean;
  setShellFlags: (flags: {
    workspace: WorkspaceId;
    isLandingMode?: boolean;
    isProfileMode?: boolean;
  }) => void;
}

const ShellLayoutContext = createContext<ShellLayoutContextValue | null>(null);

export function ShellLayoutProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const routeParsed = useMemo(() => parseRouteFromPathname(pathname), [pathname]);

  const density = useSyncExternalStore<DensityMode>(
    subscribeDensity,
    readDensityClient,
    () => "comfortable"
  );

  const [shellFlags, setShellFlagsState] = useState<{
    workspace: WorkspaceId;
    isLandingMode: boolean;
    isProfileMode: boolean;
  }>(() => ({
    workspace: routeParsed.workspace,
    isLandingMode: routeParsed.isLanding,
    isProfileMode: routeParsed.isProfile,
  }));

  useIsomorphicLayoutEffect(() => {
    let targetWorkspace = routeParsed.workspace;
    if (routeParsed.isProfile && typeof window !== "undefined") {
      try {
        const sp = new URLSearchParams(window.location.search);
        const paramWs = (sp.get("ws") || sp.get("workspace") || sp.get("from")) as WorkspaceId | null;
        const storedWs = window.sessionStorage.getItem("qrew_active_workspace") as WorkspaceId | null;
        targetWorkspace = paramWs || storedWs || "platform";
      } catch {}
    }

    setShellFlagsState((prev) => {
      if (
        prev.workspace === targetWorkspace &&
        prev.isLandingMode === routeParsed.isLanding &&
        prev.isProfileMode === routeParsed.isProfile
      ) {
        return prev;
      }
      return {
        workspace: targetWorkspace,
        isLandingMode: routeParsed.isLanding,
        isProfileMode: routeParsed.isProfile,
      };
    });
  }, [routeParsed.workspace, routeParsed.isLanding, routeParsed.isProfile]);

  const setShellFlags = useCallback(
    (flags: { workspace: WorkspaceId; isLandingMode?: boolean; isProfileMode?: boolean }) => {
      setShellFlagsState((prev) => {
        const nextLanding = Boolean(flags.isLandingMode);
        const nextProfile = Boolean(flags.isProfileMode);
        if (
          prev.workspace === flags.workspace &&
          prev.isLandingMode === nextLanding &&
          prev.isProfileMode === nextProfile
        ) {
          return prev;
        }
        return {
          workspace: flags.workspace,
          isLandingMode: nextLanding,
          isProfileMode: nextProfile,
        };
      });
    },
    []
  );

  useIsomorphicLayoutEffect(() => {
    const body = document.body;
    body.setAttribute("data-workspace", shellFlags.workspace);
    body.classList.remove(
      "ws-qrew-account",
      "ws-platform",
      "ws-super-admin",
      "ws-tenant",
      "ws-tenant-super-admin",
      "ws-office",
      "ws-office-admin",
      "ws-office-config",
      "ws-ui-components",
      "ws-department",
      "ws-member",
      "ws-landing",
      "ws-tenant-landing"
    );
    body.classList.add(`ws-${shellFlags.workspace}`);
    body.classList.toggle("landing-mode", shellFlags.isLandingMode);
    body.classList.toggle("profile-mode", shellFlags.isProfileMode);
    body.classList.toggle("density-compact", density === "compact");
  }, [density, shellFlags]);

  const setDensity = useCallback((next: DensityMode) => {
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
      for (const listener of densityListeners) listener();
    } catch {}
  }, []);

  const value = useMemo<ShellLayoutContextValue>(
    () => ({
      density,
      setDensity,
      activeWorkspace: shellFlags.workspace,
      isLandingMode: shellFlags.isLandingMode,
      isProfileMode: shellFlags.isProfileMode,
      setShellFlags,
    }),
    [density, setDensity, shellFlags, setShellFlags]
  );

  return (
    <ShellLayoutContext.Provider value={value}>{children}</ShellLayoutContext.Provider>
  );
}

export function useShellLayout(): ShellLayoutContextValue {
  const ctx = useContext(ShellLayoutContext);
  if (!ctx) {
    throw new Error("useShellLayout must be used inside ShellLayoutProvider.");
  }
  return ctx;
}
