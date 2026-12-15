"use client";

import React from "react";
import { API_MODE, isApiError } from "@/api";
import { WorkspaceSwitcherPills } from "@/components/shell/WorkspaceSwitcherPills";
import { Alert, Badge, Button, EmptyState, Skeleton, Stack } from "@/components/ui";
import type { DemoSwitcherPresetItem } from "./auth-helpers";
import styles from "./Auth.module.css";

export function DemoCredentialsSection({
  demoPresets,
  selectedPreset,
  selectedDemoId,
  isPending,
  error,
  isFetching,
  onRefetch,
  onSelect,
}: {
  demoPresets: readonly DemoSwitcherPresetItem[];
  selectedPreset: DemoSwitcherPresetItem | null;
  selectedDemoId: string | null;
  isPending: boolean;
  error: Error | null;
  isFetching: boolean;
  onRefetch: () => void;
  onSelect: (preset: DemoSwitcherPresetItem) => void;
}) {
  // Literal env check: inlined at build time so `http` bundles drop this markup.
  if (process.env.NEXT_PUBLIC_API_MODE === "http" || API_MODE !== "mock") return null;

  return (
    <Stack gap="2-5" as="section" className={styles.demoSection} aria-labelledby="demo-credentials-heading">
      <Stack direction="horizontal" justify="between" align="start" gap="2-5" wrap>
        <div>
          <h2 id="demo-credentials-heading" className={styles.demoTitle}>
            Demo Credentials
          </h2>
          <p className={styles.demoDesc}>
            Click any workspace role to auto-fill its demo email and password above.
          </p>
        </div>
        {selectedPreset ? <Badge variant="accent">{selectedPreset.roleLabel}</Badge> : null}
      </Stack>

      {isPending ? (
        <div
          className={styles.skeletonPills}
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="sr-only">Loading demo credentials…</span>
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton
              key={idx}
              width="var(--space-16)"
              height="var(--control-h-md)"
            />
          ))}
        </div>
      ) : error ? (
        isApiError(error) && error.isForbidden ? (
          <Alert
            variant="warning"
            title="Demo presets restricted"
            description={error.message}
          />
        ) : (
          <Alert
            variant="danger"
            title="Couldn't load demo credentials"
            description={error.message}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={onRefetch}
                loading={isFetching}
              >
                Retry
              </Button>
            }
          />
        )
      ) : demoPresets.length === 0 ? (
        <EmptyState
          size="sm"
          variant="dashed"
          icon="info"
          title="No demo presets available"
          description="Enter your credentials manually above or create a new Qrew account."
        />
      ) : (
        <WorkspaceSwitcherPills
          mode="select"
          items={demoPresets}
          selectedId={selectedDemoId}
          onSelect={onSelect}
          ariaLabel="Demo credentials"
          className="demo-pills-bar"
        />
      )}
    </Stack>
  );
}
