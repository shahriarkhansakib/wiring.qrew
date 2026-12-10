import { isApiError } from "@/api";
import {
  isCatalogPermissionGranted,
  type PermissionAccessType,
  type PermissionCatalogDto,
  type PermissionCatalogItemDto,
} from "@/contracts";
import { ROLE_COLOR_PALETTE } from "@/lib/role-colors";

export const OFFICE_ROLE_COLORS = [
  { label: "Blurple", hex: ROLE_COLOR_PALETTE[0] },
  { label: "Ocean Blue", hex: ROLE_COLOR_PALETTE[1] },
  { label: "Maritime Teal", hex: ROLE_COLOR_PALETTE[8] },
  { label: "Emerald", hex: ROLE_COLOR_PALETTE[5] },
  { label: "Amber", hex: ROLE_COLOR_PALETTE[6] },
  { label: "Crimson", hex: ROLE_COLOR_PALETTE[4] },
  { label: "Executive Slate", hex: ROLE_COLOR_PALETTE[7] },
] as const;

export const TYPE_LABELS: Record<PermissionAccessType, string> = {
  read: "View",
  write: "Modify",
  danger: "Destructive",
};

export const ACCESS_TYPES: ReadonlyArray<{ id: PermissionAccessType; label: string }> = [
  { id: "read", label: "View" },
  { id: "write", label: "Modify" },
  { id: "danger", label: "Destructive" },
];

export interface OfficeCatalogCategory {
  readonly catName: string;
  readonly perms: readonly PermissionCatalogItemDto[];
  readonly visible: readonly PermissionCatalogItemDto[];
}

export function extractOfficeCatalogCategories(
  catalog: PermissionCatalogDto | undefined
): ReadonlyArray<readonly [string, readonly PermissionCatalogItemDto[]]> {
  const officeScope = catalog?.scopes.find((s) => s.id === "office");
  if (!officeScope) return [];
  return officeScope.categories.map((cat) => [cat.name, cat.permissions] as const);
}

export function filterOfficeCatalogCategories(
  categories: ReadonlyArray<readonly [string, readonly PermissionCatalogItemDto[]]>,
  searchQuery: string,
  activeTypes: ReadonlySet<PermissionAccessType>
): OfficeCatalogCategory[] {
  const queryLower = searchQuery.trim().toLowerCase();
  const result: OfficeCatalogCategory[] = [];
  for (const [catName, perms] of categories) {
    const visible = perms.filter((p) => {
      if (activeTypes.size > 0 && !activeTypes.has(p.type)) return false;
      if (!queryLower) return true;
      return `${p.key} ${p.title} ${p.description} ${p.legacyKeys.join(" ")}`
        .toLowerCase()
        .includes(queryLower);
    });
    if (visible.length > 0) {
      result.push({ catName, perms, visible });
    }
  }
  return result;
}

export function countGrantedPermissions(
  perms: readonly PermissionCatalogItemDto[],
  grantedSet: ReadonlySet<string>
): number {
  return perms.filter((p) => isCatalogPermissionGranted(p, grantedSet)).length;
}

export function mapOfficeRoleApiError(error: unknown, fallback: string): {
  formError: string | null;
  fieldErrors: { name?: string; description?: string; color?: string };
} {
  if (!isApiError(error)) {
    return {
      formError: error instanceof Error ? error.message : fallback,
      fieldErrors: {},
    };
  }
  const fieldErrors: { name?: string; description?: string; color?: string } = {};
  for (const detail of error.details) {
    if (detail.field === "name" && !fieldErrors.name) fieldErrors.name = detail.message;
    else if (detail.field === "description" && !fieldErrors.description) {
      fieldErrors.description = detail.message;
    } else if (detail.field === "color" && !fieldErrors.color) {
      fieldErrors.color = detail.message;
    }
  }
  const hasFieldError = Boolean(fieldErrors.name || fieldErrors.description || fieldErrors.color);
  return {
    formError: hasFieldError ? null : error.message,
    fieldErrors,
  };
}
