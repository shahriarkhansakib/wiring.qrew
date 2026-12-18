import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, CLIENT_ERROR_CODES } from "@/api";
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
    it("keeps the user signed in and shows an error toast when sign-out fails", async () => {
      const networkError = new ApiError({
        status: 0,
        code: CLIENT_ERROR_CODES.network,
        message: "Could not reach the server. Check your connection and try again.",
      });
      const signOut = vi.fn().mockRejectedValue(networkError);
      const tenantSignOut = vi.fn();
      const navigate = vi.fn();
      const showToast = vi.fn();

      const ok = await executeSignOut({
        memberTenantSlug: null,
        signOut,
        tenantSignOut,
        navigate,
        showToast,
      });

      expect(ok).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
      expect(showToast).toHaveBeenCalledWith(
        "Could not reach the server. Check your connection and try again.",
        "danger"
      );
    });
  });
});
