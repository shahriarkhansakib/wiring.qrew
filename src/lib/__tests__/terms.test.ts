import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { resolveEffectiveOfficeLabels } from "@/contracts";
import { SEED_IDS } from "../seed-ids";
import { TermsContext } from "../terms-context";
import {
  buildTerms,
  buildTermsFromEffectiveTerms,
  DEFAULT_TERMS,
  formatTermCount,
  getTerm,
  terms,
  useModuleLabel,
  useTerms,
  withArticle,
  type TermKey,
} from "../terms";

describe("terms dictionary and helpers", () => {
  describe("happy paths", () => {
    it("exposes standardized English defaults and capitalized variants", () => {
      expect(DEFAULT_TERMS).toEqual({
        tenant: "tenant",
        tenants: "tenants",
        office: "office",
        offices: "offices",
        member: "member",
        members: "members",
      });

      expect(terms.tenant).toBe("tenant");
      expect(terms.tenants).toBe("tenants");
      expect(terms.office).toBe("office");
      expect(terms.offices).toBe("offices");
      expect(terms.member).toBe("member");
      expect(terms.members).toBe("members");

      expect(terms.Tenant).toBe("Tenant");
      expect(terms.Tenants).toBe("Tenants");
      expect(terms.Office).toBe("Office");
      expect(terms.Offices).toBe("Offices");
      expect(terms.Member).toBe("Member");
      expect(terms.Members).toBe("Members");

      function DefaultTermsProbe() {
        const t = useTerms();
        return React.createElement("span", null, `${t.Tenant}|${t.Offices}`);
      }
      expect(renderToStaticMarkup(React.createElement(DefaultTermsProbe))).toContain(
        "Tenant|Offices"
      );
    });

    it("resolves singular and plural forms by count and optional capitalization", () => {
      expect(getTerm("office", { count: 1 })).toBe("office");
      expect(getTerm("office", { count: 2 })).toBe("offices");
      expect(getTerm("offices", { count: 1, capitalize: true })).toBe("Office");
      expect(getTerm("tenant", { count: 0, capitalize: true })).toBe("Tenants");

      expect(formatTermCount(1, "office", { capitalize: true })).toBe("1 Office");
      expect(formatTermCount(3, "office", { capitalize: true })).toBe("3 Offices");
      expect(formatTermCount(0, "member", { capitalize: true })).toBe("0 Members");
    });

    it("applies custom overrides cleanly through buildTerms and TermsProvider", () => {
      const custom = buildTerms({ tenant: "workspace", office: "depot" });
      expect(custom.tenant).toBe("workspace");
      expect(custom.tenants).toBe("workspaces");
      expect(custom.Tenant).toBe("Workspace");
      expect(custom.Tenants).toBe("Workspaces");
      expect(custom.office).toBe("depot");
      expect(custom.offices).toBe("depots");
      expect(custom.Office).toBe("Depot");
      expect(custom.Offices).toBe("Depots");
      expect(custom.member).toBe("member");

      function ProviderProbe() {
        const t = useTerms();
        const cust = useModuleLabel("clients");
        return React.createElement("span", null, `${t.Offices}|${cust.nav}`);
      }

      const html = renderToStaticMarkup(
        React.createElement(
          TermsContext.Provider,
          {
            value: {
              dictionary: buildTerms({
                office: "branch",
                offices: "branches",
                member: "agent",
                members: "agents",
              }),
              moduleLabels: {
                clients: {
                  nav: "Partners",
                  singular: "Partner",
                  plural: "Partners",
                },
              },
              effectiveLabelsDto: null,
              tenantLabelsDto: null,
            },
          },
          React.createElement(ProviderProbe)
        )
      );
      expect(html).toContain("Branches|Partners");

      const resolved = resolveEffectiveOfficeLabels({
        officeLabelsByModule: { clients: { nav: "Partners" } },
      });
      expect(resolved.clients.nav).toBe("Partners");
      expect(resolved.clients.singular).toBe("Client");
      expect(resolved.orders.nav).toBe("Orders");
      expect(SEED_IDS.tenant.sst).toBeTruthy();

      const fromEffective = buildTermsFromEffectiveTerms({
        tenant: { singular: "Organization", plural: "Organizations" },
        office: { singular: "HQ", plural: "HQs" },
        member: { singular: "Agent", plural: "Agents" },
      });
      expect(fromEffective.tenant).toBe("organization");
      expect(fromEffective.Tenant).toBe("Organization");
      expect(fromEffective.office).toBe("HQ");
      expect(fromEffective.Office).toBe("HQ");
      expect(fromEffective.member).toBe("agent");
      expect(fromEffective.Members).toBe("Agents");
    });
  });

  describe("edge cases", () => {
    it("picks a or an by the first letter of the term", () => {
      expect(withArticle(terms.office)).toBe("an office");
      expect(withArticle(terms.tenant)).toBe("a tenant");
      expect(withArticle("Office")).toBe("an Office");
      expect(withArticle("branch")).toBe("a branch");
    });

    it("auto-pluralizes sibilant and consonant-y singular overrides and respects explicit plurals", () => {
      const sibilant = buildTerms({ office: "branch" });
      expect(sibilant.offices).toBe("branches");
      expect(sibilant.Offices).toBe("Branches");

      const consonantY = buildTerms({ tenant: "agency" });
      expect(consonantY.tenants).toBe("agencies");
      expect(consonantY.Tenants).toBe("Agencies");

      const explicitPlural = buildTerms({ member: "person", members: "people" });
      expect(explicitPlural.member).toBe("person");
      expect(explicitPlural.members).toBe("people");
      expect(explicitPlural.Members).toBe("People");
    });

    it("ignores blank or whitespace-only overrides and handles Unicode or Bangla text safely", () => {
      const withBlank = buildTerms({ tenant: "   ", office: "" });
      expect(withBlank.tenant).toBe("tenant");
      expect(withBlank.offices).toBe("offices");

      const bangla = buildTerms({ office: "অফিস", offices: "অফিসসমূহ" });
      expect(bangla.Office).toBe("অফিস");
      expect(formatTermCount(2, "office", { dictionary: bangla })).toBe("2 অফিসসমূহ");
    });

    it("uses plural form for negative counts and zero", () => {
      expect(formatTermCount(0, "office")).toBe("0 offices");
      expect(formatTermCount(-2, "tenant")).toBe("-2 tenants");
    });
  });

  describe("error cases", () => {
    it("throws a RangeError for an unknown term key", () => {
      expect(() => getTerm("shop" as TermKey)).toThrow(RangeError);
      expect(() => getTerm("shop" as TermKey)).toThrow('Unknown term key: "shop"');
      expect(() => formatTermCount(1, "branch" as TermKey)).toThrow(RangeError);
      expect(() => getTerm("" as TermKey)).toThrow('Unknown term key: ""');
    });

    it("throws a RangeError when formatTermCount receives a non-finite count", () => {
      expect(() => formatTermCount(Number.NaN, "office")).toThrow(RangeError);
      expect(() => formatTermCount(Number.POSITIVE_INFINITY, "tenant")).toThrow(RangeError);
    });
  });
});
