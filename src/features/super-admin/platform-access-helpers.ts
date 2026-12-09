import { isApiError } from "@/api";
import type { PlatformUserDto } from "@/contracts";

export interface PlatformAccessMetrics {
  totalCount: number;
  ownerCount: number;
  mfaEnrolledCount: number;
  activeCount: number;
  suspendedCount: number;
}

export interface ParsedApiFormErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
}

export const SAFETY_CONSTRAINTS: ReadonlyArray<{ rule: string; status: string }> = [
  {
    rule: "Platform Owner is the highest authority — no second-administrator approval needed",
    status: "Enforced",
  },
  {
    rule: "No invitation workflow — only existing Super Admin creates accounts directly",
    status: "Enforced",
  },
  {
    rule: "MFA is mandatory — temporary bypass is prohibited",
    status: "Enforced",
  },
  {
    rule: "Platform roles are separate from tenant/office roles",
    status: "Enforced",
  },
  {
    rule: "Last usable Super Admin is protected from deletion/suspension",
    status: "Enforced",
  },
];

export function computePlatformAccessMetrics(
  users: readonly PlatformUserDto[]
): PlatformAccessMetrics {
  let ownerCount = 0;
  let mfaEnrolledCount = 0;
  let activeCount = 0;
  let suspendedCount = 0;

  for (const user of users) {
    if (user.platformRole === "Platform Owner") ownerCount += 1;
    if (user.mfaEnrolled) mfaEnrolledCount += 1;
    if (user.status === "active") activeCount += 1;
    else suspendedCount += 1;
  }

  return {
    totalCount: users.length,
    ownerCount,
    mfaEnrolledCount,
    activeCount,
    suspendedCount,
  };
}

export function filterPlatformUsers(
  users: readonly PlatformUserDto[],
  searchQuery: string,
  roleFilter: string
): PlatformUserDto[] {
  const q = searchQuery.trim().toLowerCase();
  return users.filter((user) => {
    const matchesRole = !roleFilter || user.platformRole === roleFilter;
    const matchesQuery =
      !q ||
      user.name.toLowerCase().includes(q) ||
      user.email.toLowerCase().includes(q) ||
      user.platformRole.toLowerCase().includes(q) ||
      user.status.toLowerCase().includes(q);
    return matchesRole && matchesQuery;
  });
}

export function formatPlatformUserDate(isoTimestamp: string): string {
  return isoTimestamp ? isoTimestamp.slice(0, 10) : "—";
}

export function parseApiFormErrors(
  error: unknown,
  fallbackMessage: string
): ParsedApiFormErrors {
  if (!isApiError(error)) {
    return {
      fieldErrors: {},
      formError: error instanceof Error ? error.message : fallbackMessage,
    };
  }

  const fieldErrors: Record<string, string> = {};
  if (error.status === 422) {
    for (const detail of error.details) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
  }

  return {
    fieldErrors,
    formError: Object.keys(fieldErrors).length > 0 ? null : error.message,
  };
}
