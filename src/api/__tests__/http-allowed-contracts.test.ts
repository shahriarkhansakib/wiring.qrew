import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const QREW1_DIR = join(ROOT, "src", "contracts", "qrew1");
const ENDPOINTS_DIR = join(ROOT, "src", "api", "endpoints");

/**
 * Endpoint files reachable from `HTTP_ALLOWED_VIEWS` (plus auth pages).
 * Every `/api/v1` schema used in `http` mode in these files must come from `src/contracts/qrew1/`.
 */
const HTTP_ALLOWED_ENDPOINT_FILES = [
  "account.ts",
  "auth.ts",
  "commerce-customers.ts",
  "commerce-orders.ts",
  "commerce-products.ts",
  "commerce-stock.ts",
  "office-roles.ts",
  "office-settings.ts",
  "permission-catalog.ts",
  "platform-tenants.ts",
  "tenant-roles.ts",
  "tenant-workspace.ts",
] as const;

/**
 * Explicit allowlist of non-`/api/v1` (Better Auth `/api/auth/*`) or mock-only symbols
 * that are never sent/parsed on `/api/v1` in `http` mode.
 */
const NON_HTTP_V1_SYMBOLS = new Set([
  // Mock-only demo presets (`GET /api/v1/auth/demo-presets`, gated by API_MODE === "mock")
  "DemoAuthPresetListResponseSchema",
  "DemoAuthPresetListResponse",
  // Better Auth `/api/auth/*` endpoints (not `/api/v1`)
  "SignInRequestSchema",
  "SignInRequest",
  "BetterAuthSignInResponseSchema",
  "BetterAuthSignInResponse",
  "ResendVerificationEmailRequestSchema",
  "ResendVerificationEmailRequest",
  "BetterAuthUpdateUserRequestSchema",
  "BetterAuthUpdateUserRequest",
  "BetterAuthUpdateUserResponseSchema",
  "BetterAuthUpdateUserResponse",
  "BetterAuthChangePasswordRequestSchema",
  "BetterAuthChangePasswordRequest",
  "BetterAuthChangePasswordResponseSchema",
  "BetterAuthChangePasswordResponse",
  "BetterAuthTwoFactorEnableRequest",
  "BetterAuthTwoFactorEnableResponseSchema",
  "BetterAuthTwoFactorEnableResponse",
  "BetterAuthTwoFactorVerifyTotpRequest",
  "BetterAuthTwoFactorVerifyBackupCodeRequest",
  "BetterAuthTwoFactorVerifyResponseSchema",
  "BetterAuthTwoFactorVerifyResponse",
  "BetterAuthTwoFactorDisableRequest",
  "BetterAuthTwoFactorDisableResponseSchema",
  "BetterAuthTwoFactorDisableResponse",
  // Mock-only `platformTenantsApi` create/update/archive/delete/offices (hidden in `http` mode)
  "PlatformTenantListItemDtoSchema",
  "PlatformTenantListItemDto",
  "PlatformTenantListResponseSchema",
  "PlatformTenantListResponse",
  "CreatePlatformTenantRequestSchema",
  "CreatePlatformTenantRequest",
  "UpdatePlatformTenantRequestSchema",
  "UpdatePlatformTenantRequest",
  "ArchivePlatformTenantRequestSchema",
  "ArchivePlatformTenantRequest",
  "DeletePlatformTenantResponseSchema",
  "DeletePlatformTenantResponse",
  "PlatformTenantOfficeDtoSchema",
  "PlatformTenantOfficeDto",
  "PlatformTenantOfficeListResponseSchema",
  "PlatformTenantOfficeListResponse",
  "CreatePlatformTenantOfficeRequestSchema",
  "CreatePlatformTenantOfficeRequest",
  // Mock-only `officeSettingsApi.get` / `.update` (`http` mode calls `.getCommerce` only)
  "OfficeSettingsDtoSchema",
  "OfficeSettingsDto",
  "UpdateOfficeSettingsRequestSchema",
  "UpdateOfficeSettingsRequest",
]);

function collectQrew1Exports(): Set<string> {
  const exports = new Set<string>();
  for (const file of readdirSync(QREW1_DIR)) {
    if (!file.endsWith(".ts")) continue;
    const text = readFileSync(join(QREW1_DIR, file), "utf8");
    for (const match of text.matchAll(/^export\s+(?:const|type)\s+(\w+)/gm)) {
      if (match[1]) exports.add(match[1]);
    }
  }
  return exports;
}

function extractContractImports(source: string): string[] {
  const imports: string[] = [];
  const importRegex = /import\s*\{([^}]*)\}\s*from\s*["']@\/contracts["'];/g;
  for (const match of source.matchAll(importRegex)) {
    const block = match[1] ?? "";
    for (const rawPart of block.split(",")) {
      const cleaned = rawPart
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)[0]
        ?.trim();
      if (cleaned) imports.push(cleaned);
    }
  }
  return imports;
}

describe("HTTP_ALLOWED_VIEWS contract boundary", () => {
  const qrew1Exports = collectQrew1Exports();

  describe("happy paths", () => {
    it("uses only src/contracts/qrew1/ schemas for all http-mode /api/v1 endpoints", () => {
      const violations: string[] = [];

      for (const file of HTTP_ALLOWED_ENDPOINT_FILES) {
        const text = readFileSync(join(ENDPOINTS_DIR, file), "utf8");
        for (const sym of extractContractImports(text)) {
          if (NON_HTTP_V1_SYMBOLS.has(sym)) continue;
          if (!qrew1Exports.has(sym)) {
            violations.push(`${file}: ${sym}`);
          }
        }
      }

      expect(violations).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("extracts both value and type imports from @/contracts", () => {
      const parsed = extractContractImports(
        'import {\n  FooSchema,\n  type FooDto,\n  BarSchema as Baz,\n} from "@/contracts";',
      );
      expect(parsed).toEqual(["FooSchema", "FooDto", "BarSchema"]);
    });
  });

  describe("error cases", () => {
    it("flags any non-allowlisted proposed contract symbol", () => {
      const fake = extractContractImports(
        'import { ProposedOnlySchema } from "@/contracts";',
      );
      const flagged = fake.filter((s) => !NON_HTTP_V1_SYMBOLS.has(s) && !qrew1Exports.has(s));
      expect(flagged).toEqual(["ProposedOnlySchema"]);
    });
  });
});
