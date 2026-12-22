import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { createQueryClient, officeKeys, queryKeys } from "@/api";
import {
  MODULE_LABEL_DEFAULTS,
  resolveEffectiveOfficeLabels,
  resolveStructureTerms,
  resolveTenantLabels,
} from "@/contracts";
import { DataStore } from "@/lib/data-store";
import { DEFAULT_DATA } from "@/lib/seed-data";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildTermsFromEffectiveTerms, useEffectiveLabels } from "@/lib/terms";
import type { WorkspaceId } from "@/lib/types";
import { buildWorkspaceContext, getSidebarConfig } from "@/lib/workspace-config";
import { TermsProvider, useModuleLabel, useTerms } from "../TermsProvider";

const TENANT_ID = SEED_IDS.tenant.sst;
const OFFICE_ID = SEED_IDS.office.chittagong;

const terms = resolveStructureTerms({ office: { singular: "Branch", plural: "Branches" } });

function Probe() {
  const t = useTerms();
  const clients = useModuleLabel("clients");
  return React.createElement("p", null, `${t.Offices}|${t.Members}|${clients.nav}`);
}

function createTestStore(): DataStore {
  const clone = () => JSON.parse(JSON.stringify(DEFAULT_DATA));
  return new DataStore({
    loadSync: clone,
    saveSync: () => {},
    resetSync: clone,
    loadAsync: async () => clone(),
    saveAsync: async () => {},
  });
}

function TenantSidebarProbe({ workspace }: { readonly workspace: "tenant" | "office" }) {
  const { dictionary, moduleLabels, effectiveLabelsDto } = useEffectiveLabels();
  const store = createTestStore();
  const baseCtx = buildWorkspaceContext(store, workspace, "overview", {
    tenantId: TENANT_ID,
    officeId: workspace === "office" ? OFFICE_ID : undefined,
  });
  const sidebar = getSidebarConfig({
    ...baseCtx,
    termsDict: dictionary,
    moduleLabels,
    effectiveLabels: effectiveLabelsDto,
  });
  return React.createElement("p", null, sidebar.items.map((item) => item.label).join("|"));
}

function render(
  workspace: WorkspaceId,
  seed?: (qc: ReturnType<typeof createQueryClient>) => void,
  options: { officeId?: string; element?: React.ReactElement } = {}
) {
  const qc = createQueryClient();
  seed?.(qc);
  const resolvedOfficeId = "officeId" in options ? options.officeId : OFFICE_ID;
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(
        TermsProvider,
        {
          workspace,
          tenantId: TENANT_ID,
          officeId: resolvedOfficeId,
        } as React.ComponentProps<typeof TermsProvider>,
        options.element ?? React.createElement(Probe)
      )
    )
  );
}

function seedAll(qc: ReturnType<typeof createQueryClient>) {
  qc.setQueryData(queryKeys.tenant.labels(TENANT_ID), {
    tenantId: TENANT_ID,
    labels: resolveTenantLabels({
      tenantLabels: {
        clients: { nav: "Accounts" },
        members: { nav: "Crew" },
        roles: { nav: "Access Roles" },
      },
    }),
    terms,
  });
  qc.setQueryData(officeKeys.modules.labels(TENANT_ID, OFFICE_ID), {
    tenantId: TENANT_ID,
    officeId: OFFICE_ID,
    labels: resolveEffectiveOfficeLabels({ officeLabelsByModule: {} }),
    terms,
  });
}

describe("TermsProvider", () => {
  describe("happy paths", () => {
    it("shows the tenant's labels and structure words in the tenant interface", () => {
      expect(render("tenant", seedAll)).toContain("Branches|Members|Accounts");
    });

    it("shows structure words and the office's own labels (no tenant label) in an office", () => {
      expect(render("office-config", seedAll)).toContain("Branches|Members|Clients");
    });

    it("renders tenant module labels in the tenant sidebar without inheriting into the office sidebar", () => {
      const tenantSidebarHtml = render("tenant", seedAll, {
        element: React.createElement(TenantSidebarProbe, { workspace: "tenant" }),
      });
      expect(tenantSidebarHtml).toContain("Overview|Branches|Crew|Access Roles");

      const officeSidebarHtml = render("office", seedAll, {
        element: React.createElement(TenantSidebarProbe, { workspace: "office" }),
      });
      expect(officeSidebarHtml).toContain("Clients");
      expect(officeSidebarHtml).not.toContain("Accounts");
    });
  });

  describe("edge cases", () => {
    it("keeps the canonical words in platform and super-admin workspaces", () => {
      expect(render("platform", seedAll)).toContain("Offices|Members|Clients");
      expect(render("super-admin", seedAll)).toContain("Offices|Members|Clients");
    });

    it("uses defaults in an office workspace without an officeId (never falls back to tenant labels)", () => {
      expect(render("office", seedAll, { officeId: undefined })).toContain(
        "Offices|Members|Clients"
      );
    });

    it("uses the defaults for an office with no config", () => {
      const html = render("office", (qc) =>
        qc.setQueryData(officeKeys.modules.labels(TENANT_ID, OFFICE_ID), {
          tenantId: TENANT_ID,
          officeId: OFFICE_ID,
          labels: resolveEffectiveOfficeLabels({ officeLabelsByModule: {} }),
          terms: resolveStructureTerms({}),
        })
      );
      expect(html).toContain(`Offices|Members|${MODULE_LABEL_DEFAULTS.clients.nav}`);
      expect(buildTermsFromEffectiveTerms(terms).Offices).toBe("Branches");
    });
  });

  describe("error cases", () => {
    it("falls back to the defaults while the labels are missing or failed", () => {
      expect(render("tenant")).toContain("Offices|Members|Clients");
      expect(render("office")).toContain("Offices|Members|Clients");
    });
  });
});
