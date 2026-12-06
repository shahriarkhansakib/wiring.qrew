"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QrewIcon } from "@/components/ui/Icons";
import { BREAKPOINTS } from "@/lib/breakpoints";

const SPACING_SCALE = [
  { token: "--space-0", value: "0" },
  { token: "--space-0-5", value: "2px" },
  { token: "--space-1", value: "4px" },
  { token: "--space-1-5", value: "6px" },
  { token: "--space-2", value: "8px" },
  { token: "--space-2-5", value: "10px" },
  { token: "--space-3", value: "12px" },
  { token: "--space-4", value: "16px" },
  { token: "--space-5", value: "20px" },
  { token: "--space-6", value: "24px" },
  { token: "--space-8", value: "32px" },
  { token: "--space-10", value: "40px" },
  { token: "--space-12", value: "48px" },
  { token: "--space-16", value: "64px" },
] as const;

const TYPE_ROLES = [
  { role: "label", spec: "11px / 1.2 · semibold", sample: "SECTION LABEL · 0.06em" },
  { role: "sm", spec: "12.5px / 1.45 · regular", sample: "Helper text, hints, and secondary captions." },
  { role: "table", spec: "13px / 1.4 · regular", sample: "Compact table cells, badges, and dense controls." },
  { role: "body", spec: "14px / 1.5 · regular", sample: "Primary body copy for workspace descriptions and settings." },
  { role: "h3", spec: "15px / 1.4 · semibold", sample: "Subsection & Panel Header" },
  { role: "h2", spec: "18px / 1.35 · semibold", sample: "Section Heading" },
  { role: "h1", spec: "22px / 1.25 · semibold", sample: "Workspace Page Title" },
  { role: "display", spec: "28px / 1.2 · bold", sample: "Overview Display Heading" },
  { role: "mono", spec: "12.5px / 1.4 · mono", sample: "tnt_01J9M4A2K9 · 2026-12-06T12:00:00Z" },
] as const;

const WEIGHT_TOKENS = [
  { token: "--weight-regular", value: "400" },
  { token: "--weight-medium", value: "500" },
  { token: "--weight-semibold", value: "600" },
  { token: "--weight-bold", value: "700" },
  { token: "--leading-none", value: "1" },
] as const;

const LAYER_TOKENS = [
  { token: "--z-raised", value: "10", role: "Raised cards & table sticky edge" },
  { token: "--z-sticky", value: "100", role: "Sticky headers & pinned toolbars" },
  { token: "--z-dropdown", value: "1000", role: "Dropdown & action menus" },
  { token: "--z-drawer", value: "1100", role: "Slide-over drawers" },
  { token: "--z-modal", value: "1200", role: "Modal dialogs & backdrops" },
  { token: "--z-popover", value: "1300", role: "Floating popovers" },
  { token: "--z-toast", value: "1400", role: "Notification toasts" },
  { token: "--z-tooltip", value: "1500", role: "Hover & focus tooltips" },
] as const;

const CONTROL_HEIGHT_TOKENS = [
  { token: "--control-h-sm", value: "28px", note: "44px coarse" },
  { token: "--control-h-md", value: "32px", note: "44px coarse" },
  { token: "--control-h-lg", value: "40px", note: "44px coarse" },
] as const;

const ICON_SIZE_TOKENS = [
  { token: "--icon-sm", value: "14px", px: 14 },
  { token: "--icon-md", value: "16px", px: 16 },
  { token: "--icon-lg", value: "20px", px: 20 },
] as const;

const MOTION_DURATIONS = [
  { token: "--motion-duration-fast", value: "120ms" },
  { token: "--motion-duration-base", value: "200ms" },
  { token: "--motion-duration-slow", value: "280ms" },
] as const;

const MOTION_EASES = [
  { token: "--motion-ease-standard", value: "cubic-bezier(0.2, 0, 0, 1)" },
  { token: "--motion-ease-emphasized", value: "cubic-bezier(0.16, 1, 0.3, 1)" },
] as const;

export function UiComponentsOverviewView() {
  const router = useRouter();
  const [motionPreviewActive, setMotionPreviewActive] = useState(false);

  return (
    <div className="ui-overview-container" style={{ paddingTop: "var(--space-8)" }}>
      <div
        className="overview-featured-hero"
        id="featured-table-card"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) return;
          router.push("/ui-components/table");
        }}
      >
        <div className="featured-hero-content">
          <div className="featured-hero-tag">
            <span className="featured-dot" />
            <span>Primary Interactive Component</span>
          </div>
          <h2 className="featured-hero-title">Interactive Data Table</h2>
          <p className="featured-hero-desc">
            High-performance data grid with independent Excel-style column resizing, compound multi-cell click filters,
            in-header search with exact character highlighting, empty record filters, bidirectional sorting, and
            active/archive tabs.
          </p>
          <div className="featured-hero-features">
            <span className="feat-badge">
              <QrewIcon name="check" /> Independent Column Resize
            </span>
            <span className="feat-badge">
              <QrewIcon name="check" /> Compound Multi-Cell Filter
            </span>
            <span className="feat-badge">
              <QrewIcon name="check" /> In-Header Search Highlighting
            </span>
            <span className="feat-badge">
              <QrewIcon name="check" /> Empty Records Filter
            </span>
            <span className="feat-badge">
              <QrewIcon name="check" /> Column Sort by Dropdown
            </span>
            <span className="feat-badge">
              <QrewIcon name="check" /> Active &amp; Archived Tabs
            </span>
          </div>
        </div>
        <div className="featured-hero-action">
          <Link href="/ui-components/table" className="btn-launch-primary">
            <span>Open Table Interface</span>
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </Link>
        </div>
      </div>

      <section className="ui-scales-section" aria-labelledby="design-token-scales-heading">
        <header className="ui-scales-header">
          <div>
            <h2 id="design-token-scales-heading" className="ui-scales-title">
              Design Token Scales
            </h2>
            <p className="ui-scales-subtitle">
              Static layout, typography, layer, sizing, motion, and breakpoint scales defined in{" "}
              <code className="ui-scales-code">src/styles/tokens.css</code> and{" "}
              <code className="ui-scales-code">src/lib/breakpoints.ts</code>.
            </p>
          </div>
        </header>

        <div className="ui-scales-grid">
          <article className="ui-scale-card">
            <h3 className="ui-scale-card-title">Spacing Ruler</h3>
            <div className="ui-scale-ruler">
              {SPACING_SCALE.map((item) => (
                <div key={item.token} className="ui-scale-ruler-row">
                  <code className="ui-scales-code">{item.token}</code>
                  <div className="ui-scale-ruler-bar-wrap">
                    <span
                      className="ui-scale-ruler-bar"
                      style={{ width: `var(${item.token})` }}
                      aria-hidden="true"
                    />
                  </div>
                  <span className="ui-scale-meta">{item.value}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="ui-scale-card">
            <h3 className="ui-scale-card-title">Layers &amp; Breakpoints</h3>
            <div className="ui-scale-stack">
              {LAYER_TOKENS.map((layer) => (
                <div key={layer.token} className="ui-scale-kv-row">
                  <code className="ui-scales-code">{layer.token}</code>
                  <span className="ui-scale-desc">{layer.role}</span>
                  <span className="ui-scale-meta">{layer.value}</span>
                </div>
              ))}
            </div>

            <h4 className="ui-scale-subheading">Breakpoints</h4>
            <div className="ui-scale-pill-row">
              {Object.entries(BREAKPOINTS).map(([key, px]) => (
                <div key={key} className="ui-scale-chip">
                  <code className="ui-scales-code">{key}</code>
                  <span className="ui-scale-meta">{px}px</span>
                </div>
              ))}
            </div>
          </article>
        </div>

        <article className="ui-scale-card">
          <h3 className="ui-scale-card-title">Type Roles, Weights &amp; Leading</h3>
          <div className="ui-scale-pill-row">
            {WEIGHT_TOKENS.map((item) => (
              <div key={item.token} className="ui-scale-chip">
                <code className="ui-scales-code">{item.token}</code>
                <span className="ui-scale-meta">{item.value}</span>
              </div>
            ))}
          </div>
          <div className="ui-scale-type-list">
            {TYPE_ROLES.map((item) => (
              <div key={item.role} className="ui-scale-type-row">
                <code className="ui-scales-code">--type-{item.role}</code>
                <span
                  className="ui-scale-type-sample"
                  style={{
                    fontFamily: item.role === "mono" ? "var(--font-mono)" : "var(--font-sans)",
                    fontSize: `var(--type-${item.role}-size)`,
                    lineHeight: `var(--type-${item.role}-lh)`,
                    fontWeight: `var(--type-${item.role}-weight)`,
                    letterSpacing: `var(--type-${item.role}-tracking)`,
                    textTransform: item.role === "label" ? "uppercase" : undefined,
                  }}
                >
                  {item.sample}
                </span>
                <span className="ui-scale-meta">{item.spec}</span>
              </div>
            ))}
          </div>
        </article>

        <div className="ui-scales-grid">
          <article className="ui-scale-card">
            <h3 className="ui-scale-card-title">Control Heights &amp; Icon Sizes</h3>
            <div className="ui-scale-stack">
              {CONTROL_HEIGHT_TOKENS.map((ctrl) => (
                <div key={ctrl.token} className="ui-scale-kv-row">
                  <code className="ui-scales-code">{ctrl.token}</code>
                  <span
                    className="ui-scale-control-box"
                    style={{ height: `var(${ctrl.token})` }}
                  >
                    {ctrl.value}
                  </span>
                  <span className="ui-scale-meta">{ctrl.note}</span>
                </div>
              ))}
            </div>

            <h4 className="ui-scale-subheading">Icons</h4>
            <div className="ui-scale-pill-row">
              {ICON_SIZE_TOKENS.map((icon) => (
                <div key={icon.token} className="ui-scale-chip">
                  <QrewIcon name="settings" size={icon.px} />
                  <code className="ui-scales-code">{icon.token}</code>
                  <span className="ui-scale-meta">{icon.value}</span>
                </div>
              ))}
            </div>
          </article>

          <article className="ui-scale-card">
            <div className="ui-scale-card-head">
              <h3 className="ui-scale-card-title">Motion Durations &amp; Easing</h3>
              <button
                type="button"
                className="ui-scale-toggle-btn"
                onClick={() => setMotionPreviewActive((prev) => !prev)}
              >
                {motionPreviewActive ? "Reset" : "Play"}
              </button>
            </div>

            <div className="ui-scale-stack">
              {MOTION_DURATIONS.map((dur, idx) => {
                const ease = MOTION_EASES[idx % MOTION_EASES.length];
                return (
                  <div key={dur.token} className="ui-scale-motion-row">
                    <div className="ui-scale-motion-labels">
                      <code className="ui-scales-code">{dur.token}</code>
                      <span className="ui-scale-meta">
                        {dur.value} · {ease.token}
                      </span>
                    </div>
                    <div className="ui-scale-motion-track">
                      <span
                        className={`ui-scale-motion-dot ${motionPreviewActive ? "is-end" : ""}`}
                        style={{
                          transitionProperty: "transform",
                          transitionDuration: `var(${dur.token})`,
                          transitionTimingFunction: `var(${ease.token})`,
                        }}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
