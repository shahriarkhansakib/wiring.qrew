import { API_MODE, type ApiMode } from "@/api/config";
import { DEFAULT_DATA } from "./seed-data";
import type { PlatformStateData } from "./types";

/**
 * What the old `DataStore` holds in `http` mode: nothing. Real data comes from `/api/v1`, so a
 * screen that still reads the store shows an empty list, never a demo tenant or person.
 */
export const EMPTY_DATA: PlatformStateData = {
  currentUser: { id: "", name: "", email: "", platformRole: "", avatar: "" },
  users: [],
  tenants: [],
  offices: [],
  tenantMembers: [],
  officeStaff: [],
  departments: [],
  departmentMembers: [],
  officeConfigs: {},
  memberTasks: [],
  memberActivity: [],
  roles: { platform: [], tenant: [], office: [] },
  tenantStudioRoles: [],
  auditLogs: [],
  operationalFiles: [],
  premadeDeliverables: [],
  invoiceTemplates: [],
  subscriptionPlans: [],
};

/** The data a fresh `DataStore` starts from: the demo seed, or nothing in `http` mode. */
export function getDefaultStoreData(mode: ApiMode = API_MODE): PlatformStateData {
  return mode === "http" ? EMPTY_DATA : DEFAULT_DATA;
}
