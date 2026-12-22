import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../endpoints";
import { withClientTenantSlug } from "../hooks/client-host";

function openOn(hostname: string) {
  vi.stubGlobal("window", { location: { hostname } });
}

describe("withClientTenantSlug", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("happy paths", () => {
    it("looks the company up for a page that names none, such as /profile", async () => {
      openOn("app.acme.com");
      vi.spyOn(api.auth, "lookupPublicHost").mockResolvedValue({ tenantSlug: "acme" } as never);
      const run = vi.fn();

      withClientTenantSlug("/profile", null, run);

      await vi.waitFor(() => expect(run).toHaveBeenCalledWith("acme"));
    });
  });

  describe("edge cases", () => {
    it.each([
      ["localhost", "/profile", null],
      ["app.acme.com", "/office/acme/dhaka/orders", null],
      ["app.acme.com", "/profile", "acme"],
    ])("answers at once on %s for %s", (hostname, path, known) => {
      openOn(hostname);
      const lookup = vi.spyOn(api.auth, "lookupPublicHost");
      const run = vi.fn();

      withClientTenantSlug(path, known, run);

      expect(run).toHaveBeenCalledWith(known);
      expect(lookup).not.toHaveBeenCalled();
    });
  });

  describe("error cases", () => {
    it("still redirects when the address is unknown", async () => {
      openOn("app.unknown.com");
      vi.spyOn(api.auth, "lookupPublicHost").mockRejectedValue(new Error("404"));
      const run = vi.fn();

      withClientTenantSlug("/profile", null, run);

      await vi.waitFor(() => expect(run).toHaveBeenCalledWith(null));
    });
  });
});
