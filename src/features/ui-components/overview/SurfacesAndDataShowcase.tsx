"use client";

import React from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  ActionBadge,
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  RoleBadge,
  Separator,
  Skeleton,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { SectionHeading } from "./SectionHeading";
import styles from "./overview.module.css";

export function SurfacesAndDataShowcase() {
  const { showToast } = useUiFeedback();

  return (
    <>
      {/* Card & StatCard */}
      <section id="cards" className={styles.section} aria-labelledby="cards-heading">
        <SectionHeading
          id="cards-heading"
          title="Card & StatCard"
          info="Elevated surface containers sit directly on the canvas so surface depth stays meaningful."
        />

        <div className={styles.statsGrid}>
          <StatCard
            label="Active Tenants"
            value="1,284"
            delta="+8.4%"
            deltaTone="positive"
            hint="Across 14 regions"
          />
          <StatCard
            label="Median API Latency"
            value="34ms"
            delta="-6ms"
            deltaTone="positive"
            hint="p95 · 82ms"
          />
          <StatCard
            label="Pending Invitations"
            value="19"
            delta="3 expiring"
            deltaTone="negative"
            hint="Within 24h window"
          />
        </div>

        <Card className={styles.cardSolo}>
          <CardHeader>
            <div className="qrew-ui-card-heading">
              <CardTitle>Production Office Policy</CardTitle>
              <CardDescription>
                Enforced across all tenant portals when workspace isolation is active.
              </CardDescription>
            </div>
            <Badge variant="success" dot>
              Enforced
            </Badge>
          </CardHeader>
          <CardContent>
            <p className={styles.cardBodyCopy}>
              Session scopes are verified per request against live role assignments. Token previews on this page never overwrite saved tenant packages.
            </p>
          </CardContent>
          <CardFooter>
            <span className={styles.cardFooterMeta}>Verified 4m ago</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => showToast("Policy verified", "success", 1800)}
            >
              Verify Policy
            </Button>
          </CardFooter>
        </Card>
      </section>

      {/* Badges */}
      <section id="badges" className={styles.section} aria-labelledby="badges-heading">
        <SectionHeading
          id="badges-heading"
          title="Badge & Status Indicators"
          info="Semantic status pills, workspace role tags, and audit action labels."
        />

        <div className={styles.inlineRow}>
          <Badge variant="neutral">Neutral</Badge>
          <Badge variant="accent" dot>
            Accent
          </Badge>
          <Badge variant="success" dot>
            Healthy
          </Badge>
          <Badge variant="warning" dot>
            Degraded
          </Badge>
          <Badge variant="danger" dot>
            Blocked
          </Badge>
          <Badge variant="info">Preview</Badge>
          <Badge variant="mono">v2.4.0</Badge>
        </div>

        <div className={styles.inlineRow}>
          <StatusBadge status="Active" />
          <StatusBadge status="Trial" />
          <StatusBadge status="Pending" />
          <StatusBadge status="Expired" />
          <StatusBadge status="Suspended" />
          <StatusBadge status="Cancelled" />
        </div>

        <div className={styles.inlineRow}>
          <RoleBadge roleName="Platform Admin" level="platform" />
          <RoleBadge roleName="Tenant Manager" level="tenant" />
          <RoleBadge roleName="Office Staff" level="office" />
          <ActionBadge action="CREATE_OFFICE" />
          <ActionBadge action="UPDATE_ROLE" />
          <ActionBadge action="STATUS_CHANGE" />
          <ActionBadge action="DELETE_TOKEN" />
        </div>
      </section>

      {/* Data Display */}
      <section id="data" className={styles.section} aria-labelledby="data-heading">
        <SectionHeading
          id="data-heading"
          title="Data Display"
          info="Avatars with presence indicators, skeleton placeholders, and horizontal or vertical separators."
        />

        <div className={`${styles.inlineRow} ${styles.dataRow}`}>
          <Avatar name="Sarah Chen" size="sm" status="online" />
          <Avatar name="Tariq Rahman" size="md" status="away" />
          <Avatar name="Elena Rostova" size="lg" status="busy" />
          <Separator orientation="vertical" />
          <div className={styles.dataSkeletonRow}>
            <Skeleton variant="circle" width={28} height={28} />
            <div className={styles.skeletonLines}>
              <Skeleton width="80%" height={10} />
              <Skeleton width="55%" height={10} />
            </div>
          </div>
        </div>

        <Separator label="Section Separator" />
      </section>

      {/* UI States */}
      <section id="states" className={styles.section} aria-labelledby="states-heading">
        <SectionHeading
          id="states-heading"
          title="Alerts & Container States"
          info="Inline status banners plus standardized empty, loading skeleton, and error states."
        />

        <div className={styles.alertsStack}>
          <Alert
            variant="info"
            title="Live theme preview active"
            description="Token edits apply to this session only and revert automatically when leaving this page."
          />
          <Alert
            variant="success"
            title="Contrast audit passed"
            description="Primary text and accent foreground pairs satisfy WCAG 2.1 AA (>= 4.5:1)."
          />
          <Alert
            variant="warning"
            title="Custom token override detected"
            description="Verify both Light and Dark modes before copying CSS tokens."
          />
          <Alert
            variant="danger"
            title="Audit stream interrupted"
            description="Retrying automatically in 5 seconds."
            action={
              <Button
                variant="danger-soft"
                size="sm"
                onClick={() => showToast("Retrying stream...", "info", 1800)}
              >
                Retry
              </Button>
            }
          />
        </div>

        <div className={styles.statesGrid}>
          <EmptyState
            variant="dashed"
            size="sm"
            title="No offices found"
            description="Clear active filters or provision a new office in this tenant."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => showToast("Filter cleared", "info", 1600)}
              >
                Reset Filter
              </Button>
            }
          />

          <div className={styles.stateSkeletonBox} aria-label="Loading state specimen">
            <div className={styles.inlineRow}>
              <Skeleton variant="circle" width={32} height={32} />
              <div className={styles.skeletonLines}>
                <Skeleton width="55%" height={12} />
                <Skeleton width="80%" height={10} />
              </div>
            </div>
            <Skeleton width="100%" height={10} />
            <Skeleton width="72%" height={10} />
          </div>

          <Alert
            variant="danger"
            title="Failed to load directory"
            description="Service returned 503. No data was modified."
            action={
              <Button
                variant="danger-soft"
                size="sm"
                onClick={() => showToast("Retried request", "info", 1600)}
              >
                Retry
              </Button>
            }
          />
        </div>
      </section>
    </>
  );
}
