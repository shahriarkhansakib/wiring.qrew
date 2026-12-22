"use client";

import React, { useState } from "react";
import { Button, QrewIcon } from "@/components/ui";
import type { TokenId } from "@/lib/formula";
import type { FormulaTokenItem, TokenSectionGroup } from "./ops/formula-tokens";
import styles from "./TokenSidebar.module.css";

interface TokenSectionTreeProps {
  sections: readonly TokenSectionGroup[];
  renderTokenRow: (token: FormulaTokenItem) => React.ReactNode;
}

export function TokenSectionTree({ sections, renderTokenRow }: TokenSectionTreeProps) {
  const [collapsed, setCollapsed] = useState<Record<TokenId, boolean>>({});
  const [sectionTabs, setSectionTabs] = useState<Record<TokenId, "section" | "rows">>({});

  if (sections.length === 0) {
    return <span className={styles.sectionHint}>No sections yet.</span>;
  }

  return (
    <div className={styles.sectionTree}>
      {sections.map((sec) => {
        const isCollapsed = Boolean(collapsed[sec.id]);
        const activeTab = sectionTabs[sec.id] ?? "section";

        return (
          <div key={sec.id} className={styles.sectionCard}>
            <div className={styles.sectionCardHeader}>
              <Button
                size="sm"
                variant="ghost"
                className={styles.sectionToggleBtn}
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [sec.id]: !prev[sec.id] }))
                }
                aria-expanded={!isCollapsed}
              >
                <QrewIcon name={isCollapsed ? "chevronRight" : "chevronDown"} size={12} />
                <span className={`${styles.categoryDot} ${styles.dotSection}`} aria-hidden="true" />
                <span className={styles.sectionCardTitle}>{sec.title}</span>
              </Button>
              {sec.subtotalValue !== null ? (
                <span className={styles.tokenValue}>{sec.subtotalValue}</span>
              ) : null}
            </div>

            {!isCollapsed ? (
              <div className={styles.sectionCardBody}>
                <div className={styles.sectionSubTabs}>
                  <Button
                    size="sm"
                    variant={activeTab === "section" ? "secondary" : "ghost"}
                    onClick={() =>
                      setSectionTabs((prev) => ({ ...prev, [sec.id]: "section" }))
                    }
                  >
                    Section ({sec.sectionTokens.length})
                  </Button>
                  <Button
                    size="sm"
                    variant={activeTab === "rows" ? "secondary" : "ghost"}
                    onClick={() =>
                      setSectionTabs((prev) => ({ ...prev, [sec.id]: "rows" }))
                    }
                  >
                    Rows ({sec.rows.length})
                  </Button>
                </div>

                <div className={styles.tokenList}>
                  {activeTab === "section" ? (
                    sec.sectionTokens.map(renderTokenRow)
                  ) : sec.rows.length === 0 ? (
                    <span className={styles.sectionHint}>No rows in this section.</span>
                  ) : (
                    sec.rows.map(renderTokenRow)
                  )}
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
