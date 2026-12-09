import {
  MEMBER_ACCOUNT_STATUSES,
  MEMBER_ACTIVITY_TYPES,
  MEMBER_DUTY_STATUSES,
  MEMBER_TASK_CATEGORIES,
  MEMBER_TASK_PRIORITIES,
  MEMBER_TASK_STATUSES,
  type MemberAccountStatus,
  type MemberActivityDto,
  type MemberTaskDto,
  type MemberWorkspaceDto,
  type OfficeDto,
  type TenantPortalSummaryDto,
} from "@/contracts";
import type {
  Department,
  DepartmentMember,
  MemberActivity,
  MemberTask,
  Office,
  OfficeStaff,
  Tenant,
  User,
} from "@/lib/types";
import { toIsoTimestamp, toLifecycleStatus, toOfficeLifecycleStatus } from "./mappers";

function normalizeEnum<T extends string>(
  values: readonly T[],
  raw: string | undefined,
  fallback: T,
  caseInsensitive = false,
): T {
  const candidate = caseInsensitive ? (raw ?? "").toLowerCase() : raw;
  return values.includes(candidate as T) ? (candidate as T) : fallback;
}

function parseRelativeActivityTimestamp(value: string, now: Date): string | null {
  const match = value
    .trim()
    .match(/^(today|yesterday)\s*,\s*(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  const dayOffset = match[1].toLowerCase() === "yesterday" ? -1 : 0;
  let hours = Number(match[2]);
  const minutes = Number(match[3]);
  const meridiem = match[4]?.toUpperCase();
  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + dayOffset,
    hours,
    minutes,
    0,
    0,
  ).toISOString();
}

/**
 * Converts stored `MemberActivity.timestamp` values (ISO 8601 strings or seed/legacy
 * `"Today, HH:MM AM"` / `"Yesterday, HH:MM PM"` labels) into strict ISO 8601 UTC strings.
 */
export function toMemberActivityIsoTimestamp(
  value: string | undefined | null,
  now: Date = new Date(),
): string {
  if (!value) return toIsoTimestamp(value);
  return parseRelativeActivityTimestamp(value, now) ?? toIsoTimestamp(value);
}

/** Maps a store `MemberTask` record to a validated `MemberTaskDto`. */
export function toMemberTaskDto(task: MemberTask): MemberTaskDto {
  return {
    id: task.id,
    userId: task.userId,
    deptId: task.deptId,
    title: task.title,
    status: normalizeEnum(MEMBER_TASK_STATUSES, task.status, "Pending"),
    priority: normalizeEnum(MEMBER_TASK_PRIORITIES, task.priority, "Normal"),
    dueTime: task.dueTime,
    category: normalizeEnum(MEMBER_TASK_CATEGORIES, task.category, "Operations"),
  };
}

/** Maps a store `MemberActivity` record to `MemberActivityDto` with ISO 8601 `createdAt`. */
export function toMemberActivityDto(activity: MemberActivity): MemberActivityDto {
  return {
    id: activity.id,
    userId: activity.userId,
    title: activity.title,
    description: activity.description,
    createdAt: toMemberActivityIsoTimestamp(activity.timestamp),
    type: normalizeEnum(MEMBER_ACTIVITY_TYPES, activity.type, "general"),
  };
}

/** Maps Member workspace context (user, tenant, office, department/shift assignment) to DTO. */
export function toMemberWorkspaceDto(params: {
  user: User;
  tenant: Tenant | null;
  office: Office | null;
  officeStaff: OfficeStaff | null;
  department: Department | null;
  departmentMember: DepartmentMember | null;
}): MemberWorkspaceDto {
  const { user, tenant, office, officeStaff, department, departmentMember } = params;

  const tenantDto: TenantPortalSummaryDto | null = tenant
    ? {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        status: toLifecycleStatus(tenant.status) === "suspended" ? "suspended" : "active",
      }
    : null;

  const officeDto: OfficeDto | null = office
    ? {
        id: office.id,
        tenantId: office.tenantId,
        name: office.name,
        slug: office.slug,
        status: toOfficeLifecycleStatus(office.status) === "archived" ? "archived" : "active",
        createdAt: toIsoTimestamp(office.createdAt),
      }
    : null;

  const assignment =
    officeStaff && office && tenant
      ? {
          officeRole: officeStaff.officeRole,
          department: department
            ? {
                id: department.id,
                officeId: department.officeId,
                name: department.name,
                code: department.code,
                leadName: department.leadName,
              }
            : null,
          departmentRole: departmentMember?.deptRole ?? null,
          shift: departmentMember?.shift ?? "Morning (08:00 - 16:00)",
          dutyStatus: normalizeEnum(MEMBER_DUTY_STATUSES, departmentMember?.status, "On Duty"),
        }
      : null;

  return {
    member: {
      id: user.id,
      name: user.name,
      email: user.email,
      status: normalizeEnum<MemberAccountStatus>(
        MEMBER_ACCOUNT_STATUSES,
        user.status,
        "active",
        true,
      ),
    },
    tenant: tenantDto,
    office: officeDto,
    assignment,
  };
}
