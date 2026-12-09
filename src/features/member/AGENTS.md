# Member workspace (`src/features/member/`)

## Data
Migrated to `@/api` hooks (`useMemberWorkspace`, `useMemberTasks`, `useMemberActivities`, `useCreateMemberTask`, `useUpdateMemberTaskStatus`) and MSW mock handlers (`src/mocks/handlers/member.ts`). No direct `useQrewStore`, `data-store`, or `seed-data` imports.

- **Contracts:**
  - `src/contracts/qrew1/common.ts`: `UuidV7Schema`
  - `src/contracts/qrew1/tenancy.ts`: `TenantPortalSummaryDtoSchema`, `OfficeDtoSchema`
  - `src/contracts/proposed/member.ts` (`@upstream pending`): `MemberWorkspaceDtoSchema`, `MemberTaskDtoSchema`, `MemberTaskListResponseSchema`, `CreateMemberTaskRequestSchema`, `UpdateMemberTaskStatusRequestSchema`, `MemberActivityDtoSchema`, `MemberActivityListResponseSchema`, `MEMBER_ERROR_CODES`
- **Endpoints & Rules:**
  - `GET /api/v1/members/{userId}/workspace` → `200 MemberWorkspaceDto`. Validates `userId` as UUIDv7 (`422 VALIDATION_ERROR`) and resolves user profile, tenant, office, department/shift assignment, and demo switcher members (`404 MEMBER_NOT_FOUND` if unknown). Users with no `officeStaff` entry return `200` with `tenant: null`, `office: null`, and `assignment: null` (`MemberView` shows `"No office assignment"`).
  - `GET /api/v1/members/{userId}/tasks` → `200 MemberTaskDto[]`. Returns the member's own shift checklist in newest-first order (`?mock_empty=1` → `[]`). Errors: `422`, `403` (non-retry warning `Alert`), `404 MEMBER_NOT_FOUND`, `500` (retryable `Alert`).
  - `POST /api/v1/members/{userId}/tasks` → `201 MemberTaskDto`. Creates a `"Pending"` duty and prepends a `"New Task Assigned"` activity entry.
    - **Validation:** `.strict()` body; `deptId` UUIDv7 belonging to the member's assigned office/department; trimmed `title` `1–200` chars; `category` enum (`Operations`, `Inspection`, `Compliance`, `Safety`, `Reporting`, plus seed categories `Dispatch`, `Security`, `Audit`, `Review`, `Trading`); `priority` enum (`High` | `Normal` | `Low`); trimmed `dueTime` `1–60` chars → `422 VALIDATION_ERROR` with per-field `details[]` (`400` if non-JSON).
    - **Conflicts & missing targets:** unassigned user (`no officeStaff`) → `409 MEMBER_NOT_ASSIGNED`; duplicate non-completed (`Pending`/`In Progress`) duty title in same department → `409 MEMBER_TASK_DUPLICATE`; missing user or wrong-office department → `404 MEMBER_NOT_FOUND` / `404 DEPARTMENT_NOT_FOUND`.
  - `PATCH /api/v1/members/{userId}/tasks/{taskId}` → `200 MemberTaskDto`. Toggles duty status and records `"Task Completed"` / `"Task Reopened"` activity.
    - **Allowed status changes:** `Pending → Completed`, `In Progress → Completed`, `Completed → In Progress`. Disallowed or same-status transitions return `409 MEMBER_TASK_INVALID_TRANSITION`; stale `expectedStatus` (multi-tab edit) returns `409 MEMBER_TASK_CONFLICT`.
    - **Own-data scope:** Task lookups and updates require `task.userId === userId` (cross-member `taskId` answers `404 MEMBER_TASK_NOT_FOUND`). Real permission checks (`member:workspace:read`, `member:tasks:read`, `member:tasks:create`, `member:tasks:update`, `member:activities:read`) wait for issue #3 (`401`/`403` come from `?mock_error=` in mock mode).
  - `GET /api/v1/members/{userId}/activities` → `200 MemberActivityDto[]`. Returns recent shift and task events (`?mock_empty=1` → `[]`).

## What
`/member/[userId]/[view]`. Every view renders `MemberView`; the route ignores `view`.

## How
- `MemberView.tsx` orchestrates API queries/mutations and loading (`Skeleton`), empty (`EmptyState`), forbidden (`403`), and retryable error (`Alert`) states.
- `components/MemberHero.tsx` renders the profile hero card, shift summary, demo member switcher toolbar, and tenant/department navigation links.
- `components/MemberChecklistSection.tsx` renders the daily duty checklist, completion counters, optimistic conflict/error alerts, and toggle buttons.
- `components/MemberSidebarSections.tsx` renders Department & Team contacts plus Activity & Timeclock events.
- `MemberModals.tsx` exports `CreateMemberTaskModal` using `<Modal>`, `<Input>`, and `<Select>` with inline `422`/`409`/`404` error handling.
- `lib/member-helpers.ts` holds pure summary helpers and `ApiError` form/action mapping; `Member.module.css` holds screen styles using Tier 2 semantic and scale tokens.

## Why
What one member sees and does day to day.
