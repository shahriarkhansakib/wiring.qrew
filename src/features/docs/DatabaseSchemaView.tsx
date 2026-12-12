"use client";

import React from "react";
import { Alert, Badge, PageHeader, QrewIcon, Section, Stack } from "@/components/ui";
import type { DatabaseSchemaAssets } from "@/lib/docs-assets";
import { JsonbContractsPanel } from "./JsonbContractsPanel";
import styles from "./DatabaseSchemaView.module.css";

export function DatabaseSchemaView({ assets }: { assets: DatabaseSchemaAssets }) {
  const { erd, jsonb } = assets;

  return (
    <Stack direction="vertical" gap="5" className={styles.page}>
      <PageHeader
        title="Database Schema"
        badge={<Badge variant="info">Planned qrew1 E-commerce v1</Badge>}
        description="Planned PostgreSQL DDL (docs/schema/qrew1.sql) rendered via Liam ERD alongside the 9 governed JSONB column contracts from docs/schema/jsonb-manifest.json."
      />

      <div className={styles.metaRow}>
        <Badge variant="neutral">
          {erd.ok ? `${erd.tableCount} tables` : "ERD build missing"}
        </Badge>
        <Badge variant="neutral">
          {erd.ok ? `${erd.fkCount} foreign keys` : "FKs unavailable"}
        </Badge>
        <Badge variant="neutral">
          {jsonb.ok ? `${jsonb.columnCount} JSONB contracts` : "Manifest missing"}
        </Badge>
        <Badge variant="accent">Target: qrew1 PostgreSQL</Badge>
      </div>

      <Section
        title="Interactive Entity-Relationship Diagram (Liam ERD)"
        description="Planned qrew1 E-commerce v1 relational model — read-only engineering reference."
      >
        {!erd.ok ? (
          <Alert
            variant="warning"
            title="Liam ERD build unavailable"
            description={`${erd.reason} Run ${erd.command} to build the static ERD assets.`}
          />
        ) : (
          <Stack direction="vertical" gap="3">
            <div className={styles.erdToolbar}>
              <span className={styles.erdMeta}>
                Showing {erd.tableCount} tables and {erd.fkCount} foreign-key relationships from{" "}
                <code className={styles.inlineCode}>docs/schema/qrew1.sql</code>.
              </span>
              <a
                href="/api/docs/erd/index.html"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.erdOpenLink}
              >
                Open full ERD <QrewIcon name="externalLink" size={14} />
              </a>
            </div>
            <div className={styles.erdFrameWrap}>
              <iframe
                src="/api/docs/erd/index.html"
                title="Planned qrew1 PostgreSQL ERD (Liam ERD)"
                className={styles.erdFrame}
              />
            </div>
          </Stack>
        )}
      </Section>

      <Section
        title="JSONB Column Contracts"
        description="JSON Schema Draft 2020-12 definitions linked to their Zod 4 contracts in src/contracts/."
      >
        <JsonbContractsPanel jsonb={jsonb} />
      </Section>
    </Stack>
  );
}
