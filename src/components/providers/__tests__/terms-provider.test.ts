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
import type { WorkspaceId } from "@/lib/types";
import { TermsProvider, useModuleLabel, useTerms } from "../TermsProvider";

const TENANT_ID = "0194c0de-0000-7000-8000-000000000001";
const OFFICE_ID = "0194c0de-0000-7000-8000-000000000002";

const terms = resolveStructureTerms({ office: { singular: "Branch", plural: "Branches" } });

function Probe() {
  const t = useTerms();
  const clients = useModuleLabel("clients");
  return React.createElement("p", null, `${t.Offices}|${t.Members}|${clients.nav}`);
}

function render(workspace: WorkspaceId, seed?: (qc: ReturnType<typeof createQueryClient>) => void) {
  const qc = createQueryClient();
  seed?.(qc);
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(
        TermsProvider,
        { workspace, tenantId: TENANT_ID, officeId: OFFICE_ID } as React.ComponentProps<
          typeof TermsProvider
        >,
        React.createElement(Probe)
      )
    )
  );
}

function seedAll(qc: ReturnType<typeof createQueryClient>) {
  qc.setQueryData(queryKeys.tenant.labels(TENANT_ID), {
    tenantId: TENANT_ID,
    labels: resolveTenantLabels({ tenantLabels: { clients: { nav: "Accounts" } } }),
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

    it("shows structure words but the office's own labels (no tenant label) in an office", () => {
      expect(render("office-config", seedAll)).toContain("Branches|Members|Clients");
    });
  });

  describe("edge cases", () => {
    it("keeps the canonical words in platform and super-admin workspaces", () => {
      expect(render("platform", seedAll)).toContain("Offices|Members|Clients");
      expect(render("super-admin", seedAll)).toContain("Offices|Members|Clients");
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
    });
  });

  describe("error cases", () => {
    it("falls back to the defaults while the labels are missing or failed", () => {
      expect(render("tenant")).toContain("Offices|Members|Clients");
      expect(render("office")).toContain("Offices|Members|Clients");
    });
  });
});
