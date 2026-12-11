"use client";

import React, { useEffect, useRef, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Drawer,
  DropdownMenu,
  Input,
  Modal,
  SegmentedPills,
  Switch,
  Tabs,
  Tooltip,
  type ConfirmDialogVariant,
  type ModalSize,
} from "@/components/ui";
import { SectionHeading } from "./SectionHeading";
import overviewStyles from "./overview.module.css";
import tokenStyles from "./tokens.module.css";

interface NavigationAndOverlaysShowcaseProps {
  auditEnabled: boolean;
  onAuditChange: (next: boolean) => void;
}

export function NavigationAndOverlaysShowcase({
  auditEnabled,
  onAuditChange,
}: NavigationAndOverlaysShowcaseProps) {
  const { showToast } = useUiFeedback();
  const confirmTimerRef = useRef<number | null>(null);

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

  return (
    <>
      <section id="navigation" className={overviewStyles.section} aria-labelledby="nav-heading">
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

        <div className={overviewStyles.inlineRow}>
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

        <div className={overviewStyles.inlineRow}>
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
        <div className={overviewStyles.drawerBodyStack}>
          <Alert
            variant="info"
            title="Accessible Top-Layer Pattern"
            description="Press Escape or click the backdrop to close this drawer."
          />
          <Input label="Inspector Filter" placeholder="Filter properties..." />
          <Switch
            label="Show Computed Values"
            checked={auditEnabled}
            onCheckedChange={onAuditChange}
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
        <div className={tokenStyles.tokenGroups}>
          <div className={tokenStyles.tokenGroup}>
            <span className={overviewStyles.railLabel}>Dialog Size</span>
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
            <div className={tokenStyles.tokenGroup}>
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
            <p className={overviewStyles.sectionDesc}>
              Uses <code className={overviewStyles.monoCode}>--bg-elevated</code>,{" "}
              <code className={overviewStyles.monoCode}>--bg-overlay</code>, and native top-layer stacking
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
