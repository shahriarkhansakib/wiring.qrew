"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui";
import { formatCurrency, type EvaluatedToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate } from "@/lib/types";
import styles from "./TokenPoolSidebar.module.css";
import { terms } from "@/lib/terms";

const EXPENSE_CATEGORY_TOKENS = [
  { token: "LEVY_FUND", label: "Levy Fund 16.53" },
  { token: "MMD", label: "MMD 0" },
  { token: "TRANSPORTATION", label: "Transportation 0" },
  { token: "OFFICE", label: `${terms.Office} 0` },
  { token: "OTHERS", label: "Others 0" },
];

interface TokenPoolTokensTabProps {
  template: InvoiceTemplate;
  evaluatedTokens: Map<string, EvaluatedToken>;
  onInsertToken: (token: string) => void;
  onAddConstant: (scope: "Global" | "Template") => void;
}

export function TokenPoolTokensTab({
  template,
  evaluatedTokens,
  onInsertToken,
  onAddConstant,
}: TokenPoolTokensTabProps) {
  const [sectionTokenViews, setSectionTokenViews] = useState<Record<string, "rows" | "sections">>({});

  return (
    <>
      <div className={styles.groupCard}>
        <div className={styles.groupHeader}>
          <span className={styles.groupTitle}>GLOBAL CONSTANTS</span>
          <Button
            size="sm"
            variant="secondary"
            id="btn-add-global-const"
            className={styles.addConstBtn}
            onClick={() => onAddConstant("Global")}
          >
            +
          </Button>
        </div>
        <div className={styles.itemsList}>
          {Object.entries(template.globalConstants || {}).map(([key, val]) => (
            <Button
              key={key}
              variant="ghost"
              size="sm"
              className={styles.tokenBtn}
              title={`Click to insert ${key} into active formula`}
              onClick={() => onInsertToken(key)}
            >
              <span className={styles.tokenName}>
                <span className={styles.dot} />
                {key}
              </span>
              <span className={styles.tokenVal}>{val}</span>
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.groupCard}>
        <div className={styles.groupHeader}>
          <span className={styles.groupTitle}>TEMPLATE CONSTANTS</span>
          <Button
            size="sm"
            variant="secondary"
            id="btn-add-local-const"
            className={styles.addConstBtn}
            onClick={() => onAddConstant("Template")}
          >
            +
          </Button>
        </div>
        <div className={styles.itemsList}>
          {Object.keys(template.localConstants || {}).length === 0 ? (
            <div className={styles.emptyHint}>No template constants</div>
          ) : (
            Object.entries(template.localConstants || {}).map(([key, val]) => (
              <Button
                key={key}
                variant="ghost"
                size="sm"
                className={styles.tokenBtn}
                title={`Click to insert ${key} into active formula`}
                onClick={() => onInsertToken(key)}
              >
                <span className={styles.tokenName}>
                  <span className={`${styles.dot} ${styles.dotLocal}`} />
                  {key}
                </span>
                <span className={styles.tokenVal}>{val}</span>
              </Button>
            ))
          )}
        </div>
      </div>

      <div className={styles.groupCard}>
        <div className={styles.groupHeader}>
          <span className={styles.groupTitle}>FILE DETAILS</span>
        </div>
        <div className={styles.itemsList}>
          {(template.headerFields || []).map((f) => (
            <Button
              key={f.key}
              variant="ghost"
              size="sm"
              className={styles.tokenBtn}
              title={`Click to insert ${f.key} into active formula`}
              onClick={() => onInsertToken(f.key)}
            >
              <span className={styles.tokenName}>
                <span className={`${styles.dot} ${styles.dotHeader}`} />
                {f.key}
              </span>
              <span className={styles.tokenVal}>{f.value || "0"}</span>
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.groupCard}>
        <div className={styles.groupHeader}>
          <span className={styles.groupTitle}>EXPENSE CATEGORIES</span>
          <span className={styles.catPill}>EXP_TOTAL</span>
        </div>
        <div className={styles.itemsList}>
          {EXPENSE_CATEGORY_TOKENS.map((cat) => (
            <Button
              key={cat.token}
              variant="ghost"
              size="sm"
              className={styles.tokenBtn}
              onClick={() => onInsertToken(cat.token)}
            >
              <span className={styles.tokenName}>
                <span className={`${styles.dot} ${styles.dotExpense}`} />
                {cat.token}
              </span>
              <span className={styles.tokenVal}>{cat.label}</span>
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.groupCard}>
        <div className={styles.groupHeader}>
          <span className={styles.groupTitle}>SECTIONS</span>
        </div>
        <div className={styles.itemsList}>
          {(template.sections || []).map((sec) => {
            const subToken = sec.subtotal?.token || "";
            const subVal = evaluatedTokens.get(subToken.toUpperCase())?.value || 0;
            const subView = sectionTokenViews[sec.id] || "rows";
            return (
              <div key={sec.id} className={styles.sectionBlock}>
                <div className={styles.secHeader}>
                  <span className={styles.secTitleWrap}>
                    <span className={styles.secDot} />
                    <strong className={styles.secTitleText}>{sec.title}</strong>
                  </span>
                  <span className={styles.secTotal}>{formatCurrency(subVal)}</span>
                </div>

                <div className={styles.subtoggles}>
                  <Button
                    size="sm"
                    variant={subView === "rows" ? "secondary" : "ghost"}
                    className={styles.subtoggleBtn}
                    onClick={() =>
                      setSectionTokenViews((prev) => ({ ...prev, [sec.id]: "rows" }))
                    }
                  >
                    Row Tokens ({(sec.rows || []).length})
                  </Button>
                  <Button
                    size="sm"
                    variant={subView === "sections" ? "secondary" : "ghost"}
                    className={styles.subtoggleBtn}
                    onClick={() =>
                      setSectionTokenViews((prev) => ({ ...prev, [sec.id]: "sections" }))
                    }
                  >
                    Section Tokens
                  </Button>
                </div>

                <div className={styles.sublist}>
                  {subView === "rows" ? (
                    (sec.rows || []).map((r) => (
                      <Button
                        key={r.id}
                        variant="ghost"
                        size="sm"
                        className={`${styles.tokenBtn} ${styles.tokenBtnCompact}`}
                        onClick={() => onInsertToken(r.token)}
                      >
                        <span>&bull; {r.token}</span>
                        <span className={styles.tokenVal}>
                          {formatCurrency(evaluatedTokens.get(r.token.toUpperCase())?.value || 0)}
                        </span>
                      </Button>
                    ))
                  ) : (
                    <>
                      {subToken ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className={`${styles.tokenBtn} ${styles.tokenBtnCompact}`}
                          onClick={() => onInsertToken(subToken)}
                        >
                          <span>&Sigma; {subToken}</span>
                          <span className={styles.tokenValAccent}>{formatCurrency(subVal)}</span>
                        </Button>
                      ) : null}
                      {(sec.charges || []).map((c) => (
                        <Button
                          key={c.id}
                          variant="ghost"
                          size="sm"
                          className={`${styles.tokenBtn} ${styles.tokenBtnCompact}`}
                          onClick={() => onInsertToken(c.token)}
                        >
                          <span>% {c.token}</span>
                          <span className={styles.tokenVal}>
                            {formatCurrency(evaluatedTokens.get(c.token.toUpperCase())?.value || 0)}
                          </span>
                        </Button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
