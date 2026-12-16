"use client";

import React from "react";
import { Input, Section, Stack, Switch } from "@/components/ui";
import type { OfficePageConfigDto } from "@/contracts";
import styles from "./OfficeConfigShared.module.css";
import { ACTION_META } from "./office-section-config-meta";
import { useTerms } from "@/lib/terms";

type PageUpdater = (
  updater: Partial<OfficePageConfigDto> | ((current: OfficePageConfigDto) => OfficePageConfigDto)
) => void;

interface OfficeSectionWidgetsActionsProps {
  page: OfficePageConfigDto;
  updatePage: PageUpdater;
}

export function OfficeSectionWidgetsActions({
  page,
  updatePage,
}: OfficeSectionWidgetsActionsProps) {
  const terms = useTerms();
  const actionKeys = Object.keys(page.actions || {});

  return (
    <>
      {page.widgets.length > 0 ? (
        <Section
          variant="surface"
          headingLevel="h2"
          title="Summary Cards & Page Panels"
          description="Rename or show/hide KPI cards and dashboard sections."
        >
          <Stack direction="vertical" gap="2-5">
            {page.widgets.map((widget, idx) => (
              <div key={widget.id} className={styles.widgetRow}>
                <div className={styles.switchBox}>
                  <Switch
                    checked={widget.enabled}
                    label={widget.enabled ? "Shown" : "Hidden"}
                    ariaLabel={`Toggle widget ${widget.label}`}
                    onCheckedChange={(enabled) =>
                      updatePage((current) => ({
                        ...current,
                        widgets: current.widgets.map((w, i) =>
                          i === idx ? { ...w, enabled } : w
                        ),
                      }))
                    }
                  />
                </div>
                <Input
                  size="sm"
                  aria-label={`Widget label for ${widget.id}`}
                  value={widget.label}
                  onChange={(e) => {
                    const label = e.target.value;
                    updatePage((current) => ({
                      ...current,
                      widgets: current.widgets.map((w, i) => (i === idx ? { ...w, label } : w)),
                    }));
                  }}
                />
                {widget.description !== undefined ? (
                  <Input
                    size="sm"
                    aria-label={`Widget description for ${widget.id}`}
                    value={widget.description}
                    placeholder="Description"
                    onChange={(e) => {
                      const description = e.target.value;
                      updatePage((current) => ({
                        ...current,
                        widgets: current.widgets.map((w, i) =>
                          i === idx ? { ...w, description } : w
                        ),
                      }));
                    }}
                  />
                ) : (
                  <span className={styles.widgetKey}>{widget.id}</span>
                )}
              </div>
            ))}
          </Stack>
        </Section>
      ) : null}

      {actionKeys.length > 0 ? (
        <Section
          variant="surface"
          headingLevel="h2"
          title="Actions & Feature Controls"
          description={`Turn individual buttons, toolbars, and capabilities on or off in ${terms.Office}.`}
        >
          <div className={styles.actionsGrid}>
            {actionKeys.map((key) => {
              const meta = ACTION_META[key] || { label: key, hint: `Toggle feature in ${terms.Office}.` };
              const checked = Boolean(page.actions[key]);
              return (
                <div key={key} className={styles.actionToggleCard}>
                  <div className={styles.actionToggleCopy}>
                    <span className={styles.actionToggleTitle}>{meta.label}</span>
                    <span className={styles.actionToggleHint}>{meta.hint}</span>
                  </div>
                  <Switch
                    checked={checked}
                    ariaLabel={meta.label}
                    onCheckedChange={(nextChecked) =>
                      updatePage({
                        actions: {
                          ...page.actions,
                          [key]: nextChecked,
                        },
                      })
                    }
                  />
                </div>
              );
            })}
          </div>
        </Section>
      ) : null}
    </>
  );
}
