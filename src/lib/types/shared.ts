export type WorkspaceId =
  | "landing"
  | "tenant-landing"
  | "qrew-account"
  | "platform"
  | "super-admin"
  | "tenant"
  | "tenant-super-admin"
  | "office-config"
  | "office"
  | "office-admin"
  | "department"
  | "member"
  | "docs";

export type ThemeMode = "light" | "dark" | "system";
export type DensityMode = "comfortable" | "compact";

export type PlatformRole = "Platform Owner" | "Platform Admin" | "Platform User" | string;
export type TenantRole = "Tenant Admin" | "Tenant Manager" | "Tenant Member" | string;
export type OfficeRole = "Office Manager" | "Office Supervisor" | "Office Staff" | string;

export interface PanelUserInfo {
  name: string;
  role: string;
  email: string;
  address: string;
  phone?: string;
  bio?: string;
  twoFactorEnabled?: boolean;
  avatar: string;
  avatarBg: string;
  photo?: string;
}

export interface ExpenseRecord {
  id: string;
  recordId: string;
  spentBy: string;
  category: string;
  amount: string;
  numericAmount: number;
  date: string;
  file: string;
  description: string;
  archived: boolean;
  archivedAt?: string;
}

export interface DetailsModalEntry {
  title: string;
  status: string;
  entityType: string;
  createdAt: string;
  sectionTitle: string;
  subtable: Array<{
    fileName: string;
    status: string;
    arrivalDate: string;
    expenses: string;
  }>;
}

export type IconName =
  | "overview"
  | "table"
  | "tenants"
  | "offices"
  | "users"
  | "roles"
  | "audit"
  | "search"
  | "plus"
  | "edit"
  | "trash"
  | "close"
  | "chevronRight"
  | "chevronLeft"
  | "chevronDown"
  | "arrowRight"
  | "bell"
  | "menu"
  | "info"
  | "alert"
  | "power"
  | "pause"
  | "play"
  | "phone"
  | "check"
  | "refresh"
  | "reset"
  | "settings"
  | "building"
  | "department"
  | "file"
  | "dollar"
  | "shield"
  | "invoice"
  | "activity"
  | "layers"
  | "globe"
  | "folder"
  | "folderClosed"
  | "folderOpen"
  | "mapPin"
  | "building2"
  | "expand"
  | "collapse"
  | "moreHorizontal"
  | "moreVertical"
  | "archive"
  | "sun"
  | "moon"
  | "palette"
  | "eye"
  | "camera"
  | "grid"
  | "list"
  | "star"
  | "minus"
  | "qrewAccount"
  | "key"
  | "externalLink"
  | "upload"
  | "download"
  | "lock"
  | "unlock"
  | "filter"
  | "eyeOff";
