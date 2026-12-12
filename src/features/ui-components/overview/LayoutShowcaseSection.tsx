"use client";

import React, { useMemo, useState } from "react";
import { routes } from "@/lib/routes";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Badge,
  Button,
  DescriptionList,
  EmptyState,
  Grid,
  PageHeader,
  QrewIcon,
  Section,
  SegmentedPills,
  Select,
  Stack,
  StatusBadge,
  Toolbar,
  Input,
} from "@/components/ui";
import { SectionHeading } from "./SectionHeading";
import overviewStyles from "./overview.module.css";
import styles from "./LayoutShowcaseSection.module.css";

const SAMPLE_ITEMS = [
  { id: "org-1", name: "Northstar Logistics", region: "APAC", status: "Active" },
  { id: "org-2", name: "Apex Freight Terminal", region: "EMEA", status: "Trial" },
  { id: "org-3", name: "Harborline Customs", region: "AMER", status: "Pending" },
] as const;

export function LayoutShowcaseSection() {
  const { showToast } = useUiFeedback();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [gridMode, setGridMode] = useState<"fixed" | "fluid">("fixed");

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SAMPLE_ITEMS.filter((item) => {
      const matchesQuery =
        !q || item.name.toLowerCase().includes(q) || item.region.toLowerCase().includes(q);
      const matchesStatus = statusFilter === "All" || item.status === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [query, statusFilter]);

  return (
    <section id="layout" className={overviewStyles.section} aria-labelledby="layout-heading">
      <SectionHeading
        id="layout-heading"
        title="Layout Primitives"
        info="Stack, Grid, PageHeader, Toolbar, Section, DescriptionList, and EmptyState — responsive from 360px to wide viewports with tokens only."
      />

      <Stack direction="vertical" gap="6">
        {/* PageHeader */}
        <Stack direction="vertical" gap="2">
          <span className={styles.specimenLabel}>PageHeader · breadcrumbs, badge &amp; wrapping actions</span>
          <div className={styles.specimenFrame}>
            <PageHeader
              headingAs="h2"
              breadcrumbs={[
                { label: "Platform", href: routes.docs("ui-components/design-system") },
                { label: "Northstar Logistics", href: routes.docs("ui-components/design-system") },
                { label: "Regional Offices" },
              ]}
              title="Regional Offices"
              badge={<StatusBadge status="Active" />}
              description="Manage office workspaces, regional configuration, and active seat allocations."
              actions={
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => showToast("Exported office summary", "info", 1800)}
                  >
                    Export
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<QrewIcon name="plus" size={14} />}
                    onClick={() => showToast("Create Office clicked", "success", 1800)}
                  >
                    New Office
                  </Button>
                </>
              }
            />
          </div>

          <div className={styles.specimenFrame}>
            <PageHeader
              headingAs="h2"
              backLink={{ label: "Back to Directory", href: routes.docs("ui-components/design-system") }}
              title="Extremely Long Tenant Organization & Operations Control Center Title That Truncates Cleanly"
              truncateTitle
              badge={<Badge variant="accent">Truncated</Badge>}
            />
          </div>
        </Stack>

        {/* Stack & Grid */}
        <Stack direction="vertical" gap="2">
          <span className={styles.specimenLabel}>Stack &amp; Grid</span>
          <div className={styles.specimenFrame}>
            <Stack direction="vertical" gap="4">
              <Stack direction="horizontal" gap="2" align="center" justify="between" wrap>
                <Stack direction="horizontal" gap="2" align="center" wrap>
                  <Badge variant="neutral">Stack: horizontal</Badge>
                  <Badge variant="info">wrap: true</Badge>
                  <Badge variant="mono">gap=&quot;2&quot;</Badge>
                </Stack>
                <SegmentedPills
                  ariaLabel="Grid mode"
                  activeId={gridMode}
                  onChange={(id) => setGridMode(id as "fixed" | "fluid")}
                  options={[
                    { id: "fixed", label: "columns={3}" },
                    { id: "fluid", label: 'minItemWidth="180px"' },
                  ]}
                />
              </Stack>

              {gridMode === "fixed" ? (
                <Grid columns={3} gap="3">
                  <div className={styles.tile}>Col 1 · 1 col &lt;640px, 2 cols &gt;=640px, 3 cols &gt;=1024px</div>
                  <div className={styles.tile}>Col 2 · equal minmax(0, 1fr) tracks</div>
                  <div className={styles.tile}>Col 3 · safe truncation &amp; wrapping</div>
                </Grid>
              ) : (
                <Grid minItemWidth="180px" autoMode="fit" gap="3">
                  <div className={styles.tile}>Fluid A · min(180px, 100%)</div>
                  <div className={styles.tile}>Fluid B · auto-fit</div>
                  <div className={styles.tile}>Fluid C · zero 360px overflow</div>
                  <div className={styles.tile}>Fluid D · responsive rhythm</div>
                </Grid>
              )}
            </Stack>
          </div>
        </Stack>

        {/* Toolbar + EmptyState */}
        <Stack direction="vertical" gap="2">
          <span className={styles.specimenLabel}>Toolbar (attached) &amp; EmptyState</span>
          <div className={styles.attachedFrame}>
            <Toolbar
              variant="attached"
              ariaLabel="Filter sample organizations"
              start={
                <>
                  <Input
                    type="search"
                    size="sm"
                    aria-label="Search sample organizations"
                    placeholder="Search name or region..."
                    leftIcon={<QrewIcon name="search" size={14} />}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <Select
                    size="sm"
                    aria-label="Filter sample status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    options={[
                      { value: "All", label: "All Statuses" },
                      { value: "Active", label: "Active" },
                      { value: "Trial", label: "Trial" },
                      { value: "Pending", label: "Pending" },
                    ]}
                  />
                </>
              }
              end={
                <>
                  <Badge variant="neutral">
                    {filteredItems.length} of {SAMPLE_ITEMS.length}
                  </Badge>
                  {query || statusFilter !== "All" ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setQuery("");
                        setStatusFilter("All");
                      }}
                    >
                      Clear
                    </Button>
                  ) : null}
                </>
              }
            />
            <div className={styles.attachedBody}>
              {filteredItems.length === 0 ? (
                <EmptyState
                  icon="offices"
                  variant="dashed"
                  size="sm"
                  title="No matching organizations"
                  description="Clear the search query or status filter to inspect sample records."
                  action={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setQuery("");
                        setStatusFilter("All");
                      }}
                    >
                      Reset Filters
                    </Button>
                  }
                />
              ) : (
                <Grid columns={3} gap="3">
                  {filteredItems.map((item) => (
                    <div key={item.id} className={styles.tile}>
                      <Stack direction="horizontal" justify="between" align="center" gap="2">
                        <strong>{item.name}</strong>
                        <StatusBadge status={item.status} />
                      </Stack>
                    </div>
                  ))}
                </Grid>
              )}
            </div>
          </div>
        </Stack>

        {/* Section + DescriptionList */}
        <Stack direction="vertical" gap="2">
          <span className={styles.specimenLabel}>Section (surface) &amp; DescriptionList</span>
          <Section
            variant="surface"
            headingLevel="h3"
            title="Organization Metadata"
            badge={<Badge variant="mono">Tenant Spec</Badge>}
            description="Structured key-value metadata inside a semantic <section> and <dl>."
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => showToast("Metadata refreshed", "info", 1600)}
              >
                Refresh
              </Button>
            }
          >
            <DescriptionList
              columns={3}
              variant="bordered"
              items={[
                { label: "Tenant ID", value: <span className={styles.monoId}>0195f2c4-8a10-7b21</span> },
                { label: "Owner", value: "Elena Rostova" },
                { label: "Primary Region", value: "APAC · Singapore" },
                { label: "Active Offices", value: "12" },
                { label: "Provisioned Seats", value: "148 / 200" },
                { label: "Plan Tier", value: <Badge variant="accent">Enterprise</Badge> },
              ]}
            />
          </Section>
        </Stack>
      </Stack>
    </section>
  );
}
