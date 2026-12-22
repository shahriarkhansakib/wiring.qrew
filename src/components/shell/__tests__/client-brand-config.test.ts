import { describe, expect, it } from "vitest";
import type { ClientHost } from "@/lib/client-host";
import type { SidebarConfig } from "@/lib/workspace-config";
import { applyClientBrand } from "../client-brand-config";

const config: SidebarConfig = {
  brandHome: "platform",
  brandHref: "/account/hub",
  logoImg: "/assets/logo.png",
  logoText: "Q",
  logoBg: "transparent",
  brandName: "Qrew",
  brandBadge: "Tenant Admin",
  brandTitle: "Go to Platform Landing Page (qrew.com)",
  picker: null,
  identityCard: { eyebrow: "PLATFORM IDENTITY", name: "Rafiq", description: "" },
  items: [
    { label: "Overview", href: "/tenant/acme/overview", icon: "overview", active: true },
    { label: "Qrew Profile", href: "/tenant-super-admin/acme/qrew-profile", icon: "users", active: false },
    { label: "Account Hub", href: "/account/hub", icon: "overview", active: false },
  ],
  userFooter: { initials: "R", name: "Rafiq", subtitle: "" },
  footerAction: { label: "Platform", href: "/platform/overview", icon: "shield", tooltip: "Platform" },
  backHref: "/account/hub",
};

const client: ClientHost = {
  kind: "client",
  tenantSlug: "acme",
  brand: { displayName: "Acme Freight", logoUrl: "https://cdn.acme.com/logo.png", iconUrl: null },
};

describe("applyClientBrand", () => {
  describe("happy paths", () => {
    it("shows the client's logo and name, and links only to what the address serves", () => {
      const result = applyClientBrand(config, client);

      expect(result.brandName).toBe("Acme Freight");
      expect(result.logoImg).toBe("https://cdn.acme.com/logo.png");
      expect(result.brandHref).toBe("/t/acme/workspace");
      expect(result.backHref).toBe("/t/acme/workspace");
      expect(result.identityCard).toBeNull();
      expect(result.footerAction).toBeNull();
      expect(result.items.map((item) => item.label)).toEqual(["Overview", "My Profile"]);
      expect(JSON.stringify(result)).not.toMatch(/qrew account|"Qrew|\/assets\/logo/i);
    });
  });

  describe("edge cases", () => {
    it("leaves Qrew's own address exactly as it was", () => {
      expect(applyClientBrand(config, { kind: "qrew" })).toBe(config);
    });

    it("falls back to the icon, then to the initial", () => {
      const brand = { displayName: "Acme Freight", logoUrl: null, iconUrl: null };
      const plain = applyClientBrand(config, { ...client, brand } as ClientHost);
      expect(plain.logoImg).toBeNull();
      expect(plain.logoText).toBe("A");

      const icon = applyClientBrand(config, {
        ...client,
        brand: { ...brand, iconUrl: "https://cdn.acme.com/icon.png" },
      } as ClientHost);
      expect(icon.logoImg).toBe("https://cdn.acme.com/icon.png");
    });
  });

  describe("error cases", () => {
    it.each(["pending", "unknown"] as const)("shows no brand while the host is %s", (kind) => {
      const result = applyClientBrand(config, { kind });

      expect(result.brandName).toBe("");
      expect(result.logoImg).toBeNull();
      expect(result.identityCard).toBeNull();
    });
  });
});
