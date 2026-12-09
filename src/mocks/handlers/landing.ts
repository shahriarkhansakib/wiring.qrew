import { HttpResponse, http } from "msw";
import {
  TenantLandingSlugParamsSchema,
  type PlatformLandingDto,
  type TenantLandingDto,
} from "@/contracts";
import { DEFAULT_CONTEXT_IDS, routes } from "@/lib/routes";
import {
  createDefaultThemePackage,
  getEffectiveTenantFeatures,
} from "@/lib/theme-governance";
import { getTenantDomain } from "@/lib/workspace-config";
import { getMockDb } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toTenantPortalSummary } from "../mappers";

const PLATFORM_HIGHLIGHTS: PlatformLandingDto["highlights"] = [
  {
    title: "4 Isolated Tiers",
    subtitle: "Platform → Tenant → Office → Dept",
  },
  {
    title: "Next.js App Router",
    subtitle: "TypeScript & Modular Workspaces",
  },
  {
    title: "Tamper-Evident",
    subtitle: "Chronological audit activity trail",
  },
  {
    title: "Contextual RBAC",
    subtitle: "Strict tier permission isolation",
  },
];

/**
 * Public Platform & Tenant Landing handlers.
 * Both endpoints are public (no session required) and expose only non-sensitive branding,
 * counts, and workspace entry links.
 */
export const landingHandlers = [
  http.get("*/api/v1/landing/platform", () => {
    const empty = currentMockControls().empty;
    const body: PlatformLandingDto = {
      brandName: "Qrew",
      domain: "qrew.com",
      heroTitle: "Hierarchical Multi-Tenant Access Control & Operations Mesh",
      highlights: empty ? [] : PLATFORM_HIGHLIGHTS,
    };
    return HttpResponse.json(body);
  }),

  http.get("*/api/v1/landing/tenants/:tenantSlug", ({ params }) => {
    const parsed = TenantLandingSlugParamsSchema.safeParse({
      tenantSlug: params.tenantSlug,
    });
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Invalid tenant slug");
    }

    const db = getMockDb();
    const tenant = db.getTenants().find((t) => t.slug === parsed.data.tenantSlug);
    if (!tenant) {
      return errorResponse(
        404,
        "TENANT_NOT_FOUND",
        `Tenant landing "/tenant-landing/${parsed.data.tenantSlug}" not found`
      );
    }

    const summary = toTenantPortalSummary(tenant);
    const pkg = createDefaultThemePackage(tenant.id);
    const evalResult = getEffectiveTenantFeatures(tenant, pkg, new Date());
    const empty = currentMockControls().empty;
    const offices = empty ? [] : db.getOfficesByTenant(tenant.id);
    const members = empty ? [] : db.getTenantMembers(tenant.id);

    const body: TenantLandingDto = {
      ...summary,
      domain: getTenantDomain(db, tenant.id),
      lifecycleStatus: tenant.status || "Active",
      officeCount: offices.length,
      memberCount: members.length,
      branding: {
        defaultPresetId: pkg.defaultPresetId,
        defaultMode: pkg.defaultMode,
        allowModeSwitch: evalResult.features.allowModeSwitch,
      },
      links: {
        adminPanelHref: routes.tenant(tenant.slug, "overview"),
        officesHref: routes.tenant(tenant.slug, "offices"),
        staffWorkspaceHref: routes.member(DEFAULT_CONTEXT_IDS.memberId, "overview"),
        signInHref: routes.signIn(),
        signUpHref: routes.signUp(),
      },
    };
    return HttpResponse.json(body);
  }),
];
