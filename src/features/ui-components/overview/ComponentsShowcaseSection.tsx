"use client";

import React, { useEffect, useRef, useState } from "react";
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
  Checkbox,
  ConfirmDialog,
  Drawer,
  DropdownMenu,
  EmptyState,
  Input,
  Modal,
  QrewIcon,
  RoleBadge,
  SegmentedPills,
  Select,
  Separator,
  Skeleton,
  StatCard,
  StatusBadge,
  Switch,
  Tabs,
  Textarea,
  Tooltip,
  type ButtonVariant,
  type ConfirmDialogVariant,
  type ModalSize,
} from "@/components/ui";
import { SectionHeading } from "./SectionHeading";

const BUTTON_VARIANTS: Array<{ variant: ButtonVariant; label: string }> = [
  { variant: "primary", label: "primary" },
  { variant: "secondary", label: "secondary" },
  { variant: "outline", label: "outline" },
  { variant: "ghost", label: "ghost" },
  { variant: "danger", label: "danger" },
  { variant: "danger-soft", label: "danger-soft" },
];

export function ComponentsShowcaseSection() {
  const { showToast } = useUiFeedback();

  const [isLoadingBtn, setIsLoadingBtn] = useState(false);
  const loadingTimerRef = useRef<number | null>(null);
  const confirmTimerRef = useRef<number | null>(null);

  const [emailValue, setEmailValue] = useState("ops@acme-logistics.io");
  const [searchValue, setSearchValue] = useState("");
  const [roleValue, setRoleValue] = useState("tenant-admin");
  const [notesValue, setNotesValue] = useState("Restricted to APAC regional offices.");
  const [mfaRequired, setMfaRequired] = useState(true);
  const [auditEnabled, setAuditEnabled] = useState(true);

  const [activeTab, setActiveTab] = useState("general");
  const [activePill, setActivePill] = useState("all");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalSize, setModalSize] = useState<ModalSize>("md");
  const [modalScrollable, setModalScrollable] = useState(false);
  const [modalDismissible, setModalDismissible] = useState(true);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmVariant, setConfirmVariant] = useState<ConfirmDialogVariant>("default");
  const [confirmDontAsk, setConfirmDontAsk] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    return () => {
      if (loadingTimerRef.current !== null) {
        window.clearTimeout(loadingTimerRef.current);
      }
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  const triggerConfirmAction = () => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    setConfirmLoading(true);
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      setConfirmLoading(false);
      setConfirmOpen(false);
      showToast(
        confirmVariant === "danger" ? "Session key revoked" : "Policy change confirmed",
        confirmVariant === "danger" ? "danger" : "success",
        2200,
      );
    }, 600);
  };

  const triggerLoadingButton = () => {
    if (loadingTimerRef.current !== null) {
      window.clearTimeout(loadingTimerRef.current);
    }
    setIsLoadingBtn(true);
    loadingTimerRef.current = window.setTimeout(() => {
      setIsLoadingBtn(false);
      showToast("Operation completed", "success", 2200);
    }, 1200);
  };

  return (
    <>
      {/* Buttons */}
      <section id="buttons" className="design-ref-section" aria-labelledby="buttons-heading">
        <SectionHeading
          id="buttons-heading"
          title="Button"
          info="Six semantic variants across rest, disabled, small, icon-only, and async loading states."
        />

        <div className="design-rail-stack">
          {BUTTON_VARIANTS.map(({ variant, label }) => (
            <div key={variant} className="design-rail-row">
              <span className="design-rail-label">{label}</span>
              <div className="design-inline-row">
                <Button variant={variant}>Default</Button>
                <Button variant={variant} disabled>
                  Disabled
                </Button>
                <Button variant={variant} loading>
                  Loading
                </Button>
              </div>
            </div>
          ))}

          <div className="design-rail-row">
            <span className="design-rail-label">sizes &amp; async</span>
            <div className="design-inline-row">
              <Button size="sm" variant="secondary">
                Small
              </Button>
              <Button size="md" variant="secondary">
                Medium
              </Button>
              <Button size="lg" variant="secondary">
                Large
              </Button>
              <Button variant="secondary" iconOnly aria-label="Inspect table" title="Inspect table">
                <QrewIcon name="table" size={15} />
              </Button>
              <Button variant="primary" loading={isLoadingBtn} onClick={triggerLoadingButton}>
                {isLoadingBtn ? "Saving…" : "Run Async"}
              </Button>
              <Button variant="primary" leftIcon={<QrewIcon name="plus" size={14} />}>
                New Tenant
              </Button>
              <Button variant="outline" rightIcon={<QrewIcon name="arrowRight" size={14} />}>
                Continue
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Form Controls */}
      <section id="inputs" className="design-ref-section" aria-labelledby="forms-heading">
        <SectionHeading
          id="forms-heading"
          title="Input, Select & Controls"
          info="Accessible label pairing, hint and validation error messaging, disabled fields, checkboxes, and switches."
        />

        <div className="design-form-grid">
          <Input
            label="Workspace Owner Email"
            required
            value={emailValue}
            onChange={(e) => setEmailValue(e.target.value)}
            hint="Receives tenant provisioning alerts."
          />
          <Input
            label="Filter Records"
            placeholder="Search by tenant or slug..."
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            leftIcon={<QrewIcon name="search" size={14} />}
          />
          <Input
            label="Domain Slug"
            defaultValue="invalid slug!"
            error="Use lowercase letters, numbers, and hyphens only."
          />
          <Input
            label="Provisioned Tenant ID"
            value="tnt_01J9M4A2K9"
            disabled
            hint="Immutable identifier."
          />
          <Select
            label="Default Role Assignment"
            value={roleValue}
            onChange={(e) => setRoleValue(e.target.value)}
            options={[
              { value: "tenant-admin", label: "Tenant Admin" },
              { value: "office-manager", label: "Office Manager" },
              { value: "member", label: "Member (Standard)" },
            ]}
          />
          <Textarea
            label="Policy Note"
            value={notesValue}
            onChange={(e) => setNotesValue(e.target.value)}
            rows={2}
          />
        </div>

        <div className="design-toggles-row">
          <Checkbox
            label="Enforce Hardware MFA"
            description="Require WebAuthn or TOTP for all admin routes."
            checked={mfaRequired}
            onChange={(e) => setMfaRequired(e.target.checked)}
          />
          <Switch
            label="Real-time Audit Stream"
            description="Record permission mutations into PostgreSQL audit log."
            checked={auditEnabled}
            onCheckedChange={setAuditEnabled}
          />
          <Checkbox
            label="Locked Policy"
            description="Disabled checked state."
            checked
            disabled
            onChange={() => {}}
          />
          <Switch
            label="Read-only Flag"
            description="Disabled switch state."
            checked={false}
            onCheckedChange={() => {}}
            disabled
          />
        </div>
      </section>

      {/* Card & StatCard */}
      <section id="cards" className="design-ref-section" aria-labelledby="cards-heading">
        <SectionHeading
          id="cards-heading"
          title="Card & StatCard"
          info="Elevated surface containers sit directly on the canvas so surface depth stays meaningful."
        />

        <div className="design-stats-grid">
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

        <Card className="design-card-solo">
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
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.55 }}>
              Session scopes are verified per request against live role assignments. Token previews on this page never overwrite saved tenant packages.
            </p>
          </CardContent>
          <CardFooter>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
              Verified 4m ago
            </span>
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
      <section id="badges" className="design-ref-section" aria-labelledby="badges-heading">
        <SectionHeading
          id="badges-heading"
          title="Badge & Status Indicators"
          info="Semantic status pills, workspace role tags, and audit action labels."
        />

        <div className="design-inline-row">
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

        <div className="design-inline-row">
          <StatusBadge status="Active" />
          <StatusBadge status="Trial" />
          <StatusBadge status="Pending" />
          <StatusBadge status="Expired" />
          <StatusBadge status="Suspended" />
          <StatusBadge status="Cancelled" />
        </div>

        <div className="design-inline-row">
          <RoleBadge roleName="Platform Admin" level="platform" />
          <RoleBadge roleName="Tenant Manager" level="tenant" />
          <RoleBadge roleName="Office Staff" level="office" />
          <ActionBadge action="CREATE_OFFICE" />
          <ActionBadge action="UPDATE_ROLE" />
          <ActionBadge action="STATUS_CHANGE" />
          <ActionBadge action="DELETE_TOKEN" />
        </div>
      </section>

      {/* Navigation & Overlays */}
      <section id="navigation" className="design-ref-section" aria-labelledby="nav-heading">
        <SectionHeading
          id="nav-heading"
          title="Navigation, Overlays & Feedback"
          info="Keyboard-navigable tabs, segmented pills, dropdown menus, slide-over drawers, tooltips, modals, and toasts."
        />

        <Tabs
          activeId={activeTab}
          onChange={setActiveTab}
          items={[
            { id: "general", label: "General" },
            { id: "members", label: "Members", badge: 18 },
            { id: "policies", label: "Policies", badge: 4 },
            { id: "billing", label: "Billing", disabled: true },
          ]}
        />

        <div className="design-inline-row">
          <SegmentedPills
            activeId={activePill}
            onChange={setActivePill}
            options={[
              { id: "all", label: "All (24)" },
              { id: "active", label: "Active (19)" },
              { id: "archived", label: "Archived (5)" },
            ]}
          />

          <DropdownMenu
            trigger={
              <Button variant="secondary" size="sm">
                Menu ▾
              </Button>
            }
            items={[
              {
                id: "inspect",
                label: "Inspect Schema",
                onSelect: () => showToast("Inspecting schema", "info", 1800),
              },
              {
                id: "export",
                label: "Export JSON",
                onSelect: () => showToast("Export queued", "success", 1800),
              },
              { type: "separator", id: "sep-1" },
              {
                id: "revoke",
                label: "Revoke Access",
                danger: true,
                onSelect: () => showToast("Access revoked", "danger", 2000),
              },
            ]}
          />

          <Button variant="outline" size="sm" onClick={() => setDrawerOpen(true)}>
            Open Drawer
          </Button>

          <Tooltip content="Accessible via hover or keyboard focus">
            <Button variant="outline" size="sm">
              Tooltip
            </Button>
          </Tooltip>
        </div>

        <div className="design-inline-row">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setModalSize("md");
              setModalScrollable(false);
              setModalDismissible(true);
              setModalOpen(true);
            }}
          >
            Open Modal
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setModalSize("lg");
              setModalScrollable(true);
              setModalDismissible(true);
              setModalOpen(true);
            }}
          >
            Modal · Scrollable
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setConfirmVariant("default");
              setConfirmDontAsk(false);
              setConfirmOpen(true);
            }}
          >
            Confirm · Default
          </Button>

          <Button
            variant="danger-soft"
            size="sm"
            onClick={() => {
              setConfirmVariant("danger");
              setConfirmDontAsk(false);
              setConfirmOpen(true);
            }}
          >
            Confirm · Danger
          </Button>

          <Button variant="ghost" size="sm" onClick={() => showToast("Changes saved.", "success")}>
            Toast · Success
          </Button>
          <Button variant="ghost" size="sm" onClick={() => showToast("Syncing presets...", "info")}>
            Toast · Info
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => showToast("Rate limit at 85%.", "warning")}
          >
            Toast · Warning
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              showToast("Record archived.", "danger", 3500, {
                label: "Undo",
                onClick: () => showToast("Archive reverted", "info", 1800),
              })
            }
          >
            Toast · Danger
          </Button>
        </div>
      </section>

      {/* Data Display */}
      <section id="data" className="design-ref-section" aria-labelledby="data-heading">
        <SectionHeading
          id="data-heading"
          title="Data Display"
          info="Avatars with presence indicators, skeleton placeholders, and horizontal or vertical separators."
        />

        <div className="design-inline-row" style={{ gap: "16px" }}>
          <Avatar name="Sarah Chen" size="sm" status="online" />
          <Avatar name="Tariq Rahman" size="md" status="away" />
          <Avatar name="Elena Rostova" size="lg" status="busy" />
          <Separator orientation="vertical" />
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: "170px" }}>
            <Skeleton variant="circle" width={28} height={28} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
              <Skeleton width="80%" height={10} />
              <Skeleton width="55%" height={10} />
            </div>
          </div>
        </div>

        <Separator label="Section Separator" />
      </section>

      {/* UI States */}
      <section id="states" className="design-ref-section" aria-labelledby="states-heading">
        <SectionHeading
          id="states-heading"
          title="Alerts & Container States"
          info="Inline status banners plus standardized empty, loading skeleton, and error states."
        />

        <div className="design-alerts-stack">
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

        <div className="design-states-grid">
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

          <div className="design-state-skeleton-box" aria-label="Loading state specimen">
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Skeleton variant="circle" width={32} height={32} />
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "6px" }}>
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

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Component Inspection Drawer"
        description="Slide-over panel using --bg-elevated and --bg-overlay."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setDrawerOpen(false);
                showToast("Drawer action applied", "success", 1800);
              }}
            >
              Apply
            </Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <Alert
            variant="info"
            title="Accessible Top-Layer Pattern"
            description="Press Escape or click the backdrop to close this drawer."
          />
          <Input label="Inspector Filter" placeholder="Filter properties..." />
          <Switch
            label="Show Computed Values"
            checked={auditEnabled}
            onCheckedChange={setAuditEnabled}
          />
        </div>
      </Drawer>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Native Modal Dialog"
        description="Built on <dialog>.showModal() with dimmed & blurred backdrop and pinned header/footer."
        size={modalSize}
        dismissible={modalDismissible}
        headerExtra={<Badge variant="accent">{modalSize.toUpperCase()}</Badge>}
        footer={
          <>
            <Button
              variant="danger-soft"
              size="sm"
              onClick={() => {
                setConfirmVariant("danger");
                setConfirmOpen(true);
              }}
            >
              Nested Confirm
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setModalOpen(false);
                showToast("Modal changes saved", "success", 1800);
              }}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <div className="design-token-groups">
          <div className="design-token-group">
            <span className="design-rail-label">Dialog Size</span>
            <SegmentedPills
              ariaLabel="Modal size"
              activeId={modalSize}
              onChange={(id) => setModalSize(id as ModalSize)}
              options={[
                { id: "sm", label: "SM" },
                { id: "md", label: "MD" },
                { id: "lg", label: "LG" },
                { id: "xl", label: "XL" },
              ]}
            />
          </div>

          <Switch
            label="Dismissible via Escape or backdrop"
            description="Disable to simulate an unsaved-changes guard."
            checked={modalDismissible}
            onCheckedChange={setModalDismissible}
          />

          <Switch
            label="Long scrollable middle body"
            description="Header and footer stay pinned while only the body scrolls."
            checked={modalScrollable}
            onCheckedChange={setModalScrollable}
          />

          {modalScrollable ? (
            <div className="design-token-group">
              {Array.from({ length: 12 }, (_, idx) => (
                <Alert
                  key={idx}
                  variant="info"
                  title={`Audit Checkpoint #${idx + 1}`}
                  description="Top-layer dialogs keep the page inert and contain scroll chaining via overscroll-behavior: contain."
                />
              ))}
            </div>
          ) : (
            <p className="design-ref-section-desc">
              Uses <code className="design-mono-code">--bg-elevated</code>,{" "}
              <code className="design-mono-code">--bg-overlay</code>, and native top-layer stacking
              without React portals.
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={triggerConfirmAction}
        variant={confirmVariant}
        loading={confirmLoading}
        icon={confirmVariant === "danger" ? "alert" : "shield"}
        title={confirmVariant === "danger" ? "Revoke Session Key?" : "Apply Environment Policy?"}
        description={
          confirmVariant === "danger"
            ? "This immediately invalidates active API tokens for this workspace. Existing integrations will stop until rotated."
            : "This updates default retention settings across active offices in the current tenant."
        }
        confirmLabel={confirmVariant === "danger" ? "Revoke Key" : "Apply Policy"}
        doNotAskAgain={{
          label: "Don't ask me again for this session",
          checked: confirmDontAsk,
          onChange: setConfirmDontAsk,
        }}
      />
    </>
  );
}
