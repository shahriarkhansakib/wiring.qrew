import React, { Suspense } from "react";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { DepartmentView } from "@/features/department/DepartmentView";
import { SEED_IDS } from "@/lib/seed-ids";

const DEPT_VIEWS = ["overview", "members", "queue"];

export function generateStaticParams() {
  return Object.values(SEED_IDS.department).flatMap((deptId) =>
    DEPT_VIEWS.map((view) => ({ deptId, view }))
  );
}

async function DepartmentViewContent({
  params,
}: {
  params: Promise<{ deptId: string; view: string }>;
}) {
  const { deptId } = await params;
  return <DepartmentView deptId={deptId} />;
}

export default function DepartmentViewPage({
  params,
}: {
  params: Promise<{ deptId: string; view: string }>;
}) {
  return (
    <Suspense fallback={<RouteSuspenseFallback />}>
      <DepartmentViewContent params={params} />
    </Suspense>
  );
}
