"use client";

import React, { useMemo, useState } from "react";
import { Alert, Badge, Button, EmptyState, Input, QrewIcon, Select } from "@/components/ui";
import type { JsonbLoadResult } from "@/lib/docs-assets";
import styles from "./DatabaseSchemaView.module.css";

const KIND_OPTIONS = [
  { value: "all", label: "All kinds" },
  { value: "static-versioned", label: "static-versioned" },
  { value: "config-driven-dynamic", label: "config-driven-dynamic" },
  { value: "semi-structured", label: "semi-structured" },
];

export function JsonbContractsPanel({ jsonb }: { jsonb: JsonbLoadResult }) {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const filteredColumns = useMemo(() => {
    if (!jsonb.ok) return [];
    const term = search.trim().toLowerCase();
    return jsonb.columns.filter((col) => {
      if (kindFilter !== "all" && col.kind !== kindFilter) return false;
      if (!term) return true;
      return (
        col.id.toLowerCase().includes(term) ||
        col.schema.toLowerCase().includes(term) ||
        col.contract.toLowerCase().includes(term) ||
        col.description.toLowerCase().includes(term)
      );
    });
  }, [jsonb, kindFilter, search]);

  if (!jsonb.ok) {
    return (
      <Alert
        variant="warning"
        title="JSONB contract manifest unavailable"
        description={`${jsonb.reason} Run ${jsonb.command} to regenerate it.`}
      />
    );
  }

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className={styles.jsonbList}>
      <div className={styles.controlsRow}>
        <div className={styles.searchWrap}>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by table.column, Zod schema, or contract path…"
            aria-label="Filter JSONB column contracts"
            size="sm"
          />
        </div>
        <div className={styles.filterWrap}>
          <Select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value)}
            options={KIND_OPTIONS}
            aria-label="Filter by JSONB contract kind"
            size="sm"
          />
        </div>
      </div>

      {filteredColumns.length === 0 ? (
        <EmptyState
          title="No matching JSONB contracts"
          description={`Clear the search query or switch the kind filter to inspect all ${jsonb.columnCount} JSONB columns.`}
        />
      ) : (
        filteredColumns.map((col) => {
          const isOpen = Boolean(expandedIds[col.id]);
          return (
            <article key={col.id} className={styles.jsonbCard}>
              <div className={styles.jsonbCardHeader}>
                <div className={styles.jsonbTitleGroup}>
                  <span className={styles.jsonbColumnName}>{col.id}</span>
                  <p className={styles.jsonbDescription}>{col.description}</p>
                </div>
                <div className={styles.jsonbBadges}>
                  <Badge variant="accent">{col.kind}</Badge>
                  <Badge variant="neutral">{col.indexPlan}</Badge>
                </div>
              </div>

              <div className={styles.jsonbMetaGrid}>
                <span>
                  Zod schema: <code className={styles.inlineCode}>{col.schema}</code>
                </span>
                <span>
                  Contract: <code className={styles.inlineCode}>{col.contract}</code>
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={isOpen}
                  onClick={() => toggleExpanded(col.id)}
                  leftIcon={
                    <QrewIcon name={isOpen ? "chevronDown" : "chevronRight"} size={14} />
                  }
                >
                  {isOpen ? "Hide JSON Schema" : "Inspect JSON Schema"}
                </Button>
              </div>

              {isOpen ? (
                <pre className={styles.schemaPreview}>
                  {JSON.stringify(col.jsonSchema, null, 2)}
                </pre>
              ) : null}
            </article>
          );
        })
      )}
    </div>
  );
}
