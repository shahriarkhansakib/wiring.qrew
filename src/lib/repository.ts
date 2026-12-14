import { API_MODE, type ApiMode } from "@/api/config";
import { DEFAULT_DATA, STORAGE_KEY } from "./seed-data";
import { EMPTY_DATA } from "./store-defaults";
import { upgradeLegacyOfficeRoles } from "./store/access/roles";
import { cloneValue } from "./store/context";
import type { PlatformStateData } from "./types";

/**
 * Browser storage written before the ids moved to UUIDv7 (#21). It is removed, not migrated:
 * the prototype only holds demo data, so a browser with old data starts from the seed.
 */
export const OBSOLETE_STORAGE_KEYS = [
  "qrew_platform_state",
  "qrew_platform_state_v2",
  "qrew_platform_state_v3",
  "qrew_platform_state_v5",
  "qrew_admin_theme_packages_v2",
  "qrew_office_staff_meta_v1",
  "qrew_office_standard_records_v1",
] as const;

export interface QrewRepository {
  loadSync(): PlatformStateData;
  saveSync(data: PlatformStateData): void;
  resetSync(): PlatformStateData;
  loadAsync(): Promise<PlatformStateData>;
  saveAsync(data: PlatformStateData): Promise<void>;
}

export class LocalStorageQrewRepository implements QrewRepository {
  /**
   * In `http` mode the store holds no demo data: it always starts empty, ignores and clears a
   * seeded copy left in `localStorage` by an older visit, and never writes one back.
   */
  private readonly empty: boolean;

  constructor(mode: ApiMode = API_MODE) {
    this.empty = mode === "http";
  }

  private loadEmpty(): PlatformStateData {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
    return cloneValue(EMPTY_DATA);
  }

  loadSync(): PlatformStateData {
    if (this.empty) return this.loadEmpty();
    if (typeof window === "undefined") {
      return cloneValue(DEFAULT_DATA);
    }

    try {
      OBSOLETE_STORAGE_KEYS.forEach((key) => window.localStorage.removeItem(key));

      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<PlatformStateData>;
        if (!Array.isArray(parsed.tenants) || !Array.isArray(parsed.offices) || !Array.isArray(parsed.users)) {
          return this.resetSync();
        }
        const merged: PlatformStateData = {
          ...(cloneValue(DEFAULT_DATA) as PlatformStateData),
          ...parsed,
          departments:
            parsed.departments && parsed.departments.length > 0
              ? parsed.departments
              : cloneValue(DEFAULT_DATA.departments),
          departmentMembers:
            parsed.departmentMembers && parsed.departmentMembers.length > 0
              ? parsed.departmentMembers
              : cloneValue(DEFAULT_DATA.departmentMembers),
          officeConfigs:
            parsed.officeConfigs && Object.keys(parsed.officeConfigs).length > 0
              ? parsed.officeConfigs
              : cloneValue(DEFAULT_DATA.officeConfigs),
          memberTasks:
            parsed.memberTasks && parsed.memberTasks.length > 0
              ? parsed.memberTasks
              : cloneValue(DEFAULT_DATA.memberTasks),
          memberActivity:
            parsed.memberActivity && parsed.memberActivity.length > 0
              ? parsed.memberActivity
              : cloneValue(DEFAULT_DATA.memberActivity),
          operationalFiles:
            parsed.operationalFiles && parsed.operationalFiles.length > 0
              ? parsed.operationalFiles
              : cloneValue(DEFAULT_DATA.operationalFiles),
          premadeDeliverables:
            parsed.premadeDeliverables && parsed.premadeDeliverables.length > 0
              ? parsed.premadeDeliverables
              : cloneValue(DEFAULT_DATA.premadeDeliverables),
          invoiceTemplates:
            parsed.invoiceTemplates && parsed.invoiceTemplates.length > 0
              ? parsed.invoiceTemplates
              : cloneValue(DEFAULT_DATA.invoiceTemplates),
          subscriptionPlans:
            parsed.subscriptionPlans && parsed.subscriptionPlans.length > 0
              ? parsed.subscriptionPlans
              : cloneValue(DEFAULT_DATA.subscriptionPlans || []),
          tenantStudioRoles:
            parsed.tenantStudioRoles && parsed.tenantStudioRoles.length > 0
              ? parsed.tenantStudioRoles
              : cloneValue(DEFAULT_DATA.tenantStudioRoles || []),
          roles: {
            platform:
              parsed.roles?.platform && parsed.roles.platform.length > 0
                ? parsed.roles.platform
                : cloneValue(DEFAULT_DATA.roles.platform),
            tenant:
              parsed.roles?.tenant && parsed.roles.tenant.length > 0
                ? parsed.roles.tenant
                : cloneValue(DEFAULT_DATA.roles.tenant),
            office: upgradeLegacyOfficeRoles(parsed.roles?.office),
          },
        };
        return merged;
      }
    } catch (e) {
      console.warn("Could not read from localStorage, using initial dataset.", e);
    }

    const fresh = cloneValue(DEFAULT_DATA);
    this.saveSync(fresh);
    return fresh;
  }

  saveSync(data: PlatformStateData): void {
    if (this.empty || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error("Failed to write to localStorage", e);
    }
  }

  resetSync(): PlatformStateData {
    if (this.empty) return this.loadEmpty();
    const fresh = cloneValue(DEFAULT_DATA);
    this.saveSync(fresh);
    return fresh;
  }

  async loadAsync(): Promise<PlatformStateData> {
    return this.loadSync();
  }

  async saveAsync(data: PlatformStateData): Promise<void> {
    this.saveSync(data);
  }
}
