import React from "react";
import { EmptyState, PageHeader, Stack } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { terms } from "@/lib/terms";

export interface DepartmentViewProps {
  deptId?: string;
  view?: string;
}

/**
 * Placeholder for the optional Department workspace (`/department/[deptId]/[view]`).
 * Departments are optional per office and are not implemented in this prototype (#79).
 */
export function DepartmentView(props: DepartmentViewProps) {
  void props;
  return (
    <Stack gap="6">
      <PageHeader
        title="Department Workspace"
        description={`Departments are an optional workspace for ${terms.offices} that organize staff into teams.`}
      />
      <EmptyState
        variant="card"
        icon={<QrewIcon name="department" />}
        title={`Departments are optional and not set up for this ${terms.office}`}
        description={`This ${terms.office} does not use department-level rosters or queues yet. Use the ${terms.Office} and ${terms.Member} workspaces to manage daily operations.`}
      />
    </Stack>
  );
}
