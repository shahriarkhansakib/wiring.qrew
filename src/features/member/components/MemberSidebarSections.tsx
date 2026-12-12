"use client";

import React from "react";
import {
  Alert,
  Avatar,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { MemberActivityDto, MemberWorkspaceDto } from "@/contracts";
import {
  extractMemberActionError,
  formatMemberActivityTimestamp,
  getInitialLetter,
} from "../lib/member-helpers";
import styles from "../Member.module.css";

interface MemberSidebarSectionsProps {
  workspace: MemberWorkspaceDto;
  activities: MemberActivityDto[];
  isLoadingActivities: boolean;
  isFetchingActivities: boolean;
  activitiesError: unknown;
  onRetryActivities: () => void;
}

/** Right-hand sidebar cards: Department contacts and Shift Activity & Timeclock feed. */
export function MemberSidebarSections({
  workspace,
  activities,
  isLoadingActivities,
  isFetchingActivities,
  activitiesError,
  onRetryActivities,
}: MemberSidebarSectionsProps) {
  const { office, assignment } = workspace;
  const dept = assignment?.department ?? null;
  const parsedActivityError = extractMemberActionError(activitiesError);

  if (!office || !assignment) {
    return null;
  }

  return (
    <Stack gap="5">
      <Card>
        <CardHeader>
          <CardTitle>My Department &amp; Team</CardTitle>
          <CardDescription>{dept ? `${dept.name} Division` : "No department yet"}</CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="2">
            {dept ? (
              <div className={styles.teamCard}>
                <Avatar name={getInitialLetter(dept.leadName)} size="sm" />
                <div className={styles.teamMeta}>
                  <div className={styles.teamName}>{dept.leadName}</div>
                  <div className={styles.teamRole}>Department Supervisor</div>
                </div>
              </div>
            ) : null}
            <div className={styles.teamCard}>
              <Avatar name="M" size="sm" />
              <div className={styles.teamMeta}>
                <div className={styles.teamName}>{office.name}</div>
                <div className={styles.teamRole}>Dispatch Desk ({assignment.officeRole})</div>
              </div>
            </div>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Activity &amp; Timeclock</CardTitle>
          <CardDescription>Recent shift events</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoadingActivities ? (
            <Stack gap="3" role="status" aria-live="polite" aria-busy="true">
              <span className="sr-only">Loading shift activity…</span>
              {[0, 1, 2].map((idx) => (
                <div className={styles.activityRow} key={idx} aria-hidden="true">
                  <Skeleton variant="circle" width="var(--space-2)" height="var(--space-2)" />
                  <div className={styles.activityBody}>
                    <Skeleton width="55%" />
                    <Skeleton width="85%" />
                  </div>
                </div>
              ))}
            </Stack>
          ) : parsedActivityError ? (
            parsedActivityError.isForbidden ? (
              <Alert
                variant="warning"
                title="Activity feed restricted"
                description="Viewing shift activity requires the office.workspace.activity.read permission."
              />
            ) : (
              <Alert
                variant="danger"
                title="Couldn't load activity"
                description={parsedActivityError.message}
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onRetryActivities}
                    loading={isFetchingActivities}
                  >
                    Retry
                  </Button>
                }
              />
            )
          ) : activities.length === 0 ? (
            <EmptyState
              icon="activity"
              variant="plain"
              size="sm"
              title="No shift activity"
              description="No shift activity recorded yet."
            />
          ) : (
            <Stack gap="3">
              {activities.slice(0, 4).map((activity) => (
                <div key={activity.id} className={styles.activityRow}>
                  <span className={styles.activityDot} aria-hidden="true" />
                  <div className={styles.activityBody}>
                    <div className={styles.activityTitle}>{activity.title}</div>
                    <div className={styles.activityDesc}>{activity.description}</div>
                    <div className={styles.activityTime}>
                      {formatMemberActivityTimestamp(activity.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
