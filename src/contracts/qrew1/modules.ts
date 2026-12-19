// COPIED FROM qrew1 — do not edit here. Re-sync instead (see src/contracts/AGENTS.md).
// Source: shahriarkhansakib/Qrew packages/contracts/src/modules.ts
// Commit: e87c6d9595395c1af1dd6d397ef434b64ddcbaa2
// Whole file copied verbatim.
import { z } from 'zod';

/** Active atomic office module keys (8 feature modules + 7 admin-panel page modules). */
export const ACTIVE_OFFICE_MODULE_KEYS = [
  'customers',
  'orders',
  'inventory',
  'products',
  'suppliers',
  'channels',
  'ops_files',
  'workspace_tasks',
  'roles',
  'members',
  'custom_fields',
  'settings',
  'theme',
  'invoice_templates',
  'dashboard_config',
] as const;

/** Reserved module keys that cannot be granted yet. */
export const RESERVED_OFFICE_MODULE_KEYS = [
  'analytics',
  'reviews',
  'crm',
  'finances',
  'invoices',
  'expenses',
] as const;

export const ALL_OFFICE_MODULE_KEYS = [
  ...ACTIVE_OFFICE_MODULE_KEYS,
  ...RESERVED_OFFICE_MODULE_KEYS,
] as const;

export const OfficeModuleKeySchema = z.enum(ACTIVE_OFFICE_MODULE_KEYS);
export type OfficeModuleKey = z.infer<typeof OfficeModuleKeySchema>;

export const ReservedOfficeModuleKeySchema = z.enum(RESERVED_OFFICE_MODULE_KEYS);
export type ReservedOfficeModuleKey = z.infer<typeof ReservedOfficeModuleKeySchema>;

export const AnyOfficeModuleKeySchema = z.enum(ALL_OFFICE_MODULE_KEYS);
export type AnyOfficeModuleKey = z.infer<typeof AnyOfficeModuleKeySchema>;

/** Required dependencies for each active office module (ADR-0008). */
export const OFFICE_MODULE_DEPENDENCIES: Readonly<
  Record<OfficeModuleKey, readonly OfficeModuleKey[]>
> = {
  products: [],
  inventory: ['products'],
  customers: [],
  orders: ['products', 'inventory', 'customers'],
  channels: ['products', 'orders'],
  suppliers: ['products'],
  ops_files: [],
  workspace_tasks: [],
  roles: [],
  members: [],
  custom_fields: [],
  settings: [],
  theme: [],
  invoice_templates: [],
  dashboard_config: [],
};

/** Required dependencies for reserved office modules (ADR-0008). */
export const RESERVED_OFFICE_MODULE_DEPENDENCIES: Readonly<
  Record<ReservedOfficeModuleKey, readonly AnyOfficeModuleKey[]>
> = {
  analytics: ['orders', 'inventory'],
  reviews: ['products'],
  crm: ['customers'],
  finances: [],
  invoices: ['orders', 'customers'],
  expenses: ['finances'],
};

/** Combined dependency map across active and reserved modules. */
export const ALL_OFFICE_MODULE_DEPENDENCIES: Readonly<
  Record<AnyOfficeModuleKey, readonly AnyOfficeModuleKey[]>
> = {
  ...OFFICE_MODULE_DEPENDENCIES,
  ...RESERVED_OFFICE_MODULE_DEPENDENCIES,
};
