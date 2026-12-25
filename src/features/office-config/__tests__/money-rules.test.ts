import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, SetupScopeProvider, type SetupScope } from "@/api";
import { WalletsModuleConfigSchema, type OfficeModuleConfigDto } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import {
  buildConfigPayload,
  buildDraftFromConfig,
  diffModuleConfig,
  mapModuleConfigApiError,
} from "../module-config-helpers";
import { ModuleSettingsSection } from "../ModuleSettingsSection";

function walletsConfig(config: Record<string, unknown>, version = 1): OfficeModuleConfigDto {
  return {
    tenantId: SEED_IDS.tenant.sst,
    officeId: SEED_IDS.office.chittagong,
    moduleKey: "wallets",
    config,
    version,
    updatedAt: null,
    updatedBy: null,
  };
}

function renderSettings(scope: SetupScope, config: Record<string, unknown> = {}) {
  const section = React.createElement(ModuleSettingsSection, {
    moduleKey: "wallets",
    currencyCode: "BDT",
    draft: buildDraftFromConfig(walletsConfig(config)),
    disabled: false,
    fieldErrors: {},
    onChange: () => {},
  });
  return renderToStaticMarkup(React.createElement(SetupScopeProvider, { value: scope }, section));
}

describe("money rules on the Wallets configure page", () => {
  describe("happy paths", () => {
    it("shows the three switches on the platform page, with their saved state", () => {
      const html = renderSettings("platform", { controls: { flagSelfApproval: true } });
      expect(html).toContain("Money rules");
      expect(html).toContain("except the Office Owner");
      expect(html.match(/role="switch"/g)).toHaveLength(3);
      expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    });

    it("sends the switches with a platform save", () => {
      const draft = buildDraftFromConfig(walletsConfig({}));
      const config = buildConfigPayload(
        "wallets",
        { ...draft, moneyRules: { ...draft.moneyRules, ownMoneyOnly: true } },
        { platformBaseline: walletsConfig({}) }
      );
      expect(WalletsModuleConfigSchema.parse(config).controls).toEqual({
        ownMoneyOnly: true,
        flagSelfApproval: false,
        flagApprovalAboveRequest: false,
      });
    });
  });

  describe("edge cases", () => {
    it("neither shows nor sends them on the office's own page", () => {
      const stored = { controls: { ownMoneyOnly: true } };
      expect(renderSettings("office", stored)).not.toContain("Money rules");
      const draft = buildDraftFromConfig(walletsConfig(stored));
      expect(buildConfigPayload("wallets", draft)).not.toHaveProperty("controls");
    });

    it("sends no switches for another module", () => {
      const expenses = { ...walletsConfig({}), moduleKey: "expenses" as const };
      const draft = buildDraftFromConfig(expenses);
      const rules = { ...draft.moneyRules, ownMoneyOnly: true };
      expect(
        buildConfigPayload("expenses", { ...draft, moneyRules: rules }, { platformBaseline: expenses })
      ).not.toHaveProperty("controls");
    });

    it("sends the switches only when one changed, including back to off", () => {
      const stored = walletsConfig({ controls: { ownMoneyOnly: true } });
      const draft = buildDraftFromConfig(stored);
      const renamed = { ...draft, navLabel: "Cash" };
      expect(buildConfigPayload("wallets", renamed, { platformBaseline: stored })).toEqual({
        labels: { nav: "Cash" },
      });
      const off = { ...draft, moneyRules: { ...draft.moneyRules, ownMoneyOnly: false } };
      expect(buildConfigPayload("wallets", off, { platformBaseline: stored })).toMatchObject({
        controls: { ownMoneyOnly: false },
      });
    });
  });

  describe("error cases", () => {
    it("names the switch another session changed", () => {
      expect(
        diffModuleConfig(walletsConfig({}), walletsConfig({ controls: { ownMoneyOnly: true } }, 2))
      ).toEqual([{ field: "Own money only", serverValue: "on" }]);
    });

    it("shows why a save was refused", () => {
      const refused = new ApiError({
        status: 403,
        code: "SETTING_PLATFORM_ONLY",
        message: "Only the Qrew team can change this setting",
      });
      expect(mapModuleConfigApiError(refused, "Failed").formError).toBe(
        "Only the Qrew team can change this setting"
      );
    });
  });
});
