export interface RoleDefinition {
  id: string;
  key?: string;
  name: string;
  description: string;
  scopeType?: "platform" | "tenant" | "office" | string;
  isSystem?: boolean;
  color?: string;
  tenantId?: string;
  officeId?: string;
  permissions: string[];
}

export interface CreateOfficeRoleInput {
  key?: string;
  name: string;
  description?: string;
  color?: string;
  tenantId?: string;
  officeId?: string;
  permissions?: string[];
}

export interface UpdateOfficeRoleInput {
  name?: string;
  description?: string;
  color?: string;
  permissions?: string[];
}

export type RoleStudioScopeType = "platform" | "tenant" | "office";

export interface TenantStudioRole {
  id: string;
  tenantId: string | null;
  officeId: string | null;
  scopeType: RoleStudioScopeType;
  key: string;
  name: string;
  color: string | null;
  isSystem: boolean;
  permissions: string[];
  createdAt: string;
}

export interface RolesByLevel {
  platform: RoleDefinition[];
  tenant: RoleDefinition[];
  office: RoleDefinition[];
  [key: string]: RoleDefinition[];
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  resourceType: string;
  resourceId: string;
  description: string;
  timestamp: string;
}
