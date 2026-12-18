"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useAccess } from "@/components/providers/AccessProvider";
import {
  Badge,
  EmptyState,
  Grid,
  Input,
  PageHeader,
  QrewIcon,
  Section,
  Select,
  Stack,
  StatCard,
  Toolbar,
} from "@/components/ui";
import {
  getBuildCoverageEntries,
  type BuildCoverageEntry,
  type ViewBuildStatus,
} from "@/lib/build-coverage";
import { useTerms } from "@/lib/terms";
import styles from "./PlatformBuildCoverageView.module.css";

type StatusFilter = "all" | ViewBuildStatus;

export function PlatformBuildCoverageView({
  entries: providedEntries,
}: {
  entries?: readonly BuildCoverageEntry[];
} = {}) {
  const t = useTerms();
  const { isLoading: accessLoading } = useAccess();
  const [search, setSearch] = useState("");
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const entries = useMemo(() => providedEntries ?? getBuildCoverageEntries(), [providedEntries]);

  const workspaceOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const entry of entries) {
      if (!seen.has(entry.workspace)) {
        seen.set(entry.workspace, entry.workspaceLabel);
      }
    }
    return [
      { value: "all", label: "All workspaces" },
      ...Array.from(seen.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [entries]);

  const statusOptions = useMemo(
    () => [
      { value: "all", label: "All statuses" },
      { value: "live", label: "Live" },
      { value: "under-construction", label: "Under construction" },
    ],
    []
  );

  const counts = useMemo(() => {
    let live = 0;
    let underConstruction = 0;
    for (const entry of entries) {
      if (entry.status === "live") live += 1;
      else underConstruction += 1;
    }
    return { total: entries.length, live, underConstruction };
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (workspaceFilter !== "all" && entry.workspace !== workspaceFilter) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (!q) return true;
      return (
        entry.workspaceLabel.toLowerCase().includes(q) ||
        entry.viewLabel.toLowerCase().includes(q) ||
        entry.route.toLowerCase().includes(q) ||
        entry.view.toLowerCase().includes(q)
      );
    });
  }, [entries, search, workspaceFilter, statusFilter]);

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Build coverage"
        description={`Live API readiness across every prototype screen, derived from route policies and live allow-lists for all ${t.tenants} and ${t.offices}.`}
        actions={
          accessLoading ? (
            <Badge variant="neutral">Refreshing permissions…</Badge>
          ) : null
        }
      />

      <Grid columns={{ base: 1, sm: 3 }} gap="4">
        <StatCard
          label="Registered views"
          value={counts.total}
          hint="Canonical prototype routes"
          icon={<QrewIcon name="layers" size={16} />}
        />
        <StatCard
          label="Live"
          value={counts.live}
          hint="Backed by real API endpoints"
          icon={<QrewIcon name="check" size={16} />}
        />
        <StatCard
          label="Under construction"
          value={counts.underConstruction}
          hint="Browser sample data only"
          icon={<QrewIcon name="alert" size={16} />}
        />
      </Grid>

      <Section
        variant="surface"
        title="Screen readiness"
        description={`Live means the screen is wired to real Qrew API endpoints—it does not guarantee the current user has permission or that every backend change is deployed. (${filtered.length} of ${counts.total} registered views shown.)`}
      >
        <Stack gap="4">
          <Toolbar>
            <div className={styles.toolbarControls}>
              <div className={styles.searchWrap}>
                <Input
                  type="search"
                  size="sm"
                  aria-label="Filter views"
                  placeholder="Search workspace, view, or route…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className={styles.filterSelect}>
                <Select
                  size="sm"
                  aria-label="Filter by workspace"
                  value={workspaceFilter}
                  options={workspaceOptions}
                  onChange={(e) => setWorkspaceFilter(e.target.value)}
                />
              </div>
              <div className={styles.filterSelect}>
                <Select
                  size="sm"
                  aria-label="Filter by status"
                  value={statusFilter}
                  options={statusOptions}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                />
              </div>
            </div>
          </Toolbar>

          {filtered.length === 0 ? (
            <EmptyState
              size="sm"
              icon="layers"
              title="No matching views"
              description="Try clearing the search query or changing the workspace or status filter."
            />
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Workspace</th>
                    <th scope="col">View</th>
                    <th scope="col">Route</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => (
                    <tr key={entry.id}>
                      <td className={styles.workspaceCell}>{entry.workspaceLabel}</td>
                      <td className={styles.viewCell}>{entry.viewLabel}</td>
                      <td>
                        {entry.concreteHref ? (
                          <Link href={entry.concreteHref} className={styles.routeLink}>
                            {entry.route}
                          </Link>
                        ) : (
                          <code className={styles.routeCode}>{entry.route}</code>
                        )}
                      </td>
                      <td className={styles.statusCell}>
                        {entry.status === "live" ? (
                          <Badge variant="success" dot>
                            Live
                          </Badge>
                        ) : (
                          <Badge variant="warning" dot>
                            Under construction
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Stack>
      </Section>
    </Stack>
  );
}
