"use client";

import React from "react";
import type { SemanticTokens } from "@/theme";
import { SectionHeading } from "./SectionHeading";

interface FoundationsSectionProps {
  tokens: SemanticTokens;
}

const TYPE_DEMO_TEXT = "Approve the office budget";

const TYPOGRAPHY_SPECIMENS = [
  {
    name: "Label",
    sample: TYPE_DEMO_TEXT,
    size: "11px",
    lineHeight: "1.2",
    weight: "600",
    tracking: "+0.06em",
    style: {
      fontSize: "11px",
      lineHeight: 1.2,
      fontWeight: 600,
      letterSpacing: "0.06em",
      color: "var(--text-muted)",
    },
  },
  {
    name: "Small",
    sample: TYPE_DEMO_TEXT,
    size: "12.5px",
    lineHeight: "1.45",
    weight: "400",
    tracking: "0",
    style: { fontSize: "12.5px", lineHeight: 1.45, fontWeight: 400, color: "var(--text-secondary)" },
  },
  {
    name: "Body",
    sample: TYPE_DEMO_TEXT,
    size: "14px",
    lineHeight: "1.5",
    weight: "400",
    tracking: "0",
    style: { fontSize: "14px", lineHeight: 1.5, fontWeight: 400 },
  },
  {
    name: "Heading 3",
    sample: TYPE_DEMO_TEXT,
    size: "15px",
    lineHeight: "1.4",
    weight: "600",
    tracking: "0",
    style: { fontSize: "15px", lineHeight: 1.4, fontWeight: 600 },
  },
  {
    name: "Heading 2",
    sample: TYPE_DEMO_TEXT,
    size: "18px",
    lineHeight: "1.35",
    weight: "600",
    tracking: "-0.015em",
    style: { fontSize: "18px", lineHeight: 1.35, fontWeight: 600, letterSpacing: "-0.015em" },
  },
  {
    name: "Heading 1",
    sample: TYPE_DEMO_TEXT,
    size: "22px",
    lineHeight: "1.25",
    weight: "600",
    tracking: "-0.02em",
    style: { fontSize: "22px", lineHeight: 1.25, fontWeight: 600, letterSpacing: "-0.02em" },
  },
  {
    name: "Display",
    sample: TYPE_DEMO_TEXT,
    size: "28px",
    lineHeight: "1.2",
    weight: "700",
    tracking: "-0.025em",
    style: { fontSize: "28px", lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.025em" },
  },
  {
    name: "Monospace",
    sample: TYPE_DEMO_TEXT,
    size: "12.5px",
    lineHeight: "1.4",
    weight: "400",
    tracking: "0",
    style: {
      fontSize: "12.5px",
      lineHeight: 1.4,
      fontFamily: "var(--font-mono)",
      color: "var(--text-secondary)",
    },
  },
  {
    name: "Tabular",
    sample: "$148,920.50  ·  99.98%  ·  00:42:18",
    size: "15px",
    lineHeight: "1.4",
    weight: "600",
    tracking: "0",
    style: {
      fontSize: "15px",
      lineHeight: 1.4,
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
    },
  },
] as const;

export function FoundationsSection({ tokens }: FoundationsSectionProps) {
  const radiusItems = [
    { token: "--radius-xs", value: "4px" },
    { token: "--radius-sm", value: tokens["--radius-sm"] },
    { token: "--radius-md", value: tokens["--radius-md"] },
    { token: "--radius-lg", value: tokens["--radius-lg"] },
    { token: "--radius-full", value: "9999px" },
  ];

  const shadowLevels = [
    { token: "--shadow-xs" },
    { token: "--shadow-sm" },
    { token: "--shadow-md" },
    { token: "--shadow-lg" },
  ];

  const surfaceSteps = [
    { token: "--bg-canvas", label: "Canvas" },
    { token: "--bg-subtle", label: "Subtle" },
    { token: "--bg-surface", label: "Surface" },
    { token: "--bg-elevated", label: "Elevated" },
  ];

  return (
    <>
      <section id="typography" className="design-ref-section" aria-labelledby="type-heading">
        <SectionHeading
          id="type-heading"
          title="Type"
          info="System sans for UI copy, monospace for identifiers and token keys, and tabular numerals for aligned metrics."
        />

        <div className="design-type-scroll">
          <table className="design-type-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Specimen</th>
                <th className="is-spec">Size</th>
                <th className="is-spec">Line-height</th>
                <th className="is-spec">Weight</th>
                <th className="is-spec">Tracking</th>
              </tr>
            </thead>
            <tbody>
              {TYPOGRAPHY_SPECIMENS.map((item) => (
                <tr key={item.name}>
                  <td className="design-type-role">{item.name}</td>
                  <td className="design-type-sample" style={item.style}>
                    {item.sample}
                  </td>
                  <td className="is-spec">{item.size}</td>
                  <td className="is-spec">{item.lineHeight}</td>
                  <td className="is-spec">{item.weight}</td>
                  <td className="is-spec">{item.tracking}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="radius" className="design-ref-section" aria-labelledby="radius-heading">
        <SectionHeading
          id="radius-heading"
          title="Radius, Shadows & Surfaces"
          info="Corner geometry, light-mode drop shadows, and stepped surface contrast across canvas, subtle, surface, and elevated layers."
        />

        <div className="design-tile-strip">
          {radiusItems.map((item) => (
            <div key={item.token} className="design-tile-item">
              <div
                className="design-tile-box"
                style={{ borderRadius: `var(${item.token})` }}
                aria-hidden="true"
              />
              <code className="design-mono-code">{item.token}</code>
              <span className="design-muted-meta">{item.value}</span>
            </div>
          ))}
          {shadowLevels.map((lvl) => (
            <div key={lvl.token} className="design-tile-item">
              <div
                className="design-tile-box"
                style={{ borderRadius: "var(--radius-md)", boxShadow: `var(${lvl.token})` }}
                aria-hidden="true"
              />
              <code className="design-mono-code">{lvl.token}</code>
            </div>
          ))}
        </div>

        <div className="design-surface-strip">
          {surfaceSteps.map((step) => (
            <div
              key={step.token}
              className="design-surface-tile"
              style={{ backgroundColor: `var(${step.token})` }}
            >
              <span className="design-surface-label">{step.label}</span>
              <code className="design-mono-code">{step.token}</code>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
