import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createQueryClient } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import { SEED_IDS } from "@/lib/seed-ids";
import { CreateOfficeModalContent } from "../TenantWorkspaceModals";

describe("CreateOfficeModalContent", () => {
  it("omits the currency field from the create-office form", () => {
    const qc = createQueryClient();
    const html = renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(
          UiFeedbackProvider,
          null,
          React.createElement(CreateOfficeModalContent, {
            tenantId: SEED_IDS.tenant.sst,
            onCancel: () => {},
          })
        )
      )
    );
    expect(html).toContain("Slug");
    expect(html).not.toContain("Currency");
  });
});
