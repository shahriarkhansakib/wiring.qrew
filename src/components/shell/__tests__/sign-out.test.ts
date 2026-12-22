import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, CLIENT_ERROR_CODES, isAlreadySignedOutError, runSignOutRequest } from "@/api";
import { bindRedirectOnUnauthorized } from "@/components/providers/AccessProvider";
import { isSigningOut, setSigningOut } from "@/lib/auth-redirect";
import { shouldRedirectUnauthenticated } from "../RouteGuard";
import { executeSignOut, resolveSignOutDestination, signOutTenantSlug } from "../useShellSignOut";

describe("clean sign-out", () => {
  beforeEach(() => {
    setSigningOut(false);
  });

  afterEach(() => {
    setSigningOut(false);
  });

  describe("happy paths", () => {
    it("signs out a universal user to /sign-in with a Signed out toast", async () => {
      const signOut = vi.fn().mockResolvedValue(undefined);
      const tenantSignOut = vi.fn().mockResolvedValue(undefined);
      const navigate = vi.fn();
      const showToast = vi.fn();

      const ok = await executeSignOut({
        memberTenantSlug: null,
        signOut,
        tenantSignOut,
        navigate,
        showToast,
      });

      expect(ok).toBe(true);
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(tenantSignOut).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledWith("Signed out", "info");
      expect(navigate).toHaveBeenCalledWith("/sign-in");
      expect(resolveSignOutDestination(null)).toBe("/sign-in");
    });

    it("signs out a tenant member to /t/{slug}/sign-in with a Signed out toast", async () => {
      const signOut = vi.fn().mockResolvedValue(undefined);
      const tenantSignOut = vi.fn().mockResolvedValue(undefined);
      const navigate = vi.fn();
      const showToast = vi.fn();

      const ok = await executeSignOut({
        memberTenantSlug: "sst",
        signOut,
        tenantSignOut,
        navigate,
        showToast,
      });

      expect(ok).toBe(true);
      expect(tenantSignOut).toHaveBeenCalledWith("sst");
      expect(signOut).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledWith("Signed out", "info");
      expect(navigate).toHaveBeenCalledWith("/t/sst/sign-in");
      expect(resolveSignOutDestination("sst")).toBe("/t/sst/sign-in");
    });
  });

  describe("edge cases", () => {
    it("treats 401 and other 4xx from sign-out as already signed out: clears cache and navigates without error toast", async () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(["account", "access"], { subject: { userId: "u1" } });

      const navigate = vi.fn();
      const showToast = vi.fn();
      const unauthorized = new ApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Session already expired",
      });

      const runWithCache = async (err: ApiError) => {
        setSigningOut(true);
        await runSignOutRequest(() => Promise.reject(err));
        queryClient.clear();
      };

      const ok = await executeSignOut({
        memberTenantSlug: null,
        signOut: () => runWithCache(unauthorized),
        tenantSignOut: vi.fn(),
        navigate,
        showToast,
      });

      expect(ok).toBe(true);
      expect(queryClient.getQueryData(["account", "access"])).toBeUndefined();
      expect(isSigningOut()).toBe(true);
      expect(navigate).toHaveBeenCalledWith("/sign-in");
      expect(showToast).toHaveBeenCalledTimes(1);
      expect(showToast).toHaveBeenCalledWith("Signed out", "info");

      expect(isAlreadySignedOutError(new ApiError({ status: 400, code: "BAD_REQUEST", message: "No session" }))).toBe(
        true
      );
    });

    it("suppresses RouteGuard and 401 redirects while signing out", () => {
      setSigningOut(true);
      expect(isSigningOut()).toBe(true);
      expect(shouldRedirectUnauthenticated("http", false, null, "/platform/overview", isSigningOut())).toBe(
        false
      );

      const navigated: string[] = [];
      const unbind = bindRedirectOnUnauthorized(
        () => "/platform/overview",
        (url) => navigated.push(url),
        { hasHadSession: () => true }
      );
      expect(navigated).toEqual([]);
      unbind();
    });

    it("keeps universal users on universal sign-out even on tenant or office paths", () => {
      expect(signOutTenantSlug(undefined, "/tenant/sst/overview", null)).toBeNull();
      expect(signOutTenantSlug(undefined, "/office/sst/main/orders", null)).toBeNull();
      expect(signOutTenantSlug(undefined, "/office/sst/main/orders", "sst")).toBe("sst");
    });
  });

  describe("error cases", () => {
    it("keeps the user signed in and shows an error toast on network error or 5xx", async () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(["account", "access"], { subject: { userId: "u1" } });

      const networkError = new ApiError({
        status: 0,
        code: CLIENT_ERROR_CODES.network,
        message: "Could not reach the server. Check your connection and try again.",
      });
      const serverError = new ApiError({
        status: 500,
        code: "INTERNAL_ERROR",
        message: "Server error",
      });

      const runWithCache = async (err: ApiError) => {
        setSigningOut(true);
        try {
          await runSignOutRequest(() => Promise.reject(err));
          queryClient.clear();
        } catch (caught) {
          setSigningOut(false);
          throw caught;
        }
      };

      const navigate = vi.fn();
      const showToast = vi.fn();

      const okNetwork = await executeSignOut({
        memberTenantSlug: null,
        signOut: () => runWithCache(networkError),
        tenantSignOut: vi.fn(),
        navigate,
        showToast,
      });

      expect(okNetwork).toBe(false);
      expect(isSigningOut()).toBe(false);
      expect(queryClient.getQueryData(["account", "access"])).toEqual({ subject: { userId: "u1" } });
      expect(navigate).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledWith(
        "Could not reach the server. Check your connection and try again.",
        "danger"
      );

      const ok500 = await executeSignOut({
        memberTenantSlug: null,
        signOut: () => runWithCache(serverError),
        tenantSignOut: vi.fn(),
        navigate,
        showToast,
      });

      expect(ok500).toBe(false);
      expect(isSigningOut()).toBe(false);
      expect(queryClient.getQueryData(["account", "access"])).toEqual({ subject: { userId: "u1" } });
      expect(navigate).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledWith("Could not sign out. Please try again.", "danger");
    });
  });
});

describe("sign-out on a client address", () => {
  describe("edge cases", () => {
    it("sends a universal account to the tenant's sign-in", () => {
      vi.stubGlobal("document", { cookie: "qrew_client_tenant=acme" });

      expect(resolveSignOutDestination(null)).toBe("/t/acme/sign-in");
      vi.unstubAllGlobals();
    });
  });
});
