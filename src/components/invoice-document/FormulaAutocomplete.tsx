"use client";

import React from "react";
import { QrewIcon, Tooltip } from "@/components/ui";
import type { TokenId } from "@/lib/formula";
import type { FormulaTokenItem, TokenCategory } from "./ops/formula-tokens";
import styles from "./FormulaBar.module.css";

interface FormulaAutocompleteProps {
  listboxId: string;
  items: readonly FormulaTokenItem[];
  activeIndex: number;
  cyclicReasons: ReadonlyMap<TokenId, string>;
  onHoverIndex: (index: number) => void;
  onSelectToken: (token: FormulaTokenItem) => void;
}

const CATEGORY_DOT_CLASS: Record<TokenCategory, string> = {
  constant: styles.dotConstant!,
  header: styles.dotHeader!,
  column: styles.dotColumn!,
  row: styles.dotRow!,
  section: styles.dotSection!,
  grandTotal: styles.dotGrandTotal!,
};

export function FormulaAutocomplete({
  listboxId,
  items,
  activeIndex,
  cyclicReasons,
  onHoverIndex,
  onSelectToken,
}: FormulaAutocompleteProps) {
  if (items.length === 0) return null;

  return (
    <div id={listboxId} role="listbox" aria-label="Formula tokens" className={styles.autocompleteDropdown}>
      {items.map((token, idx) => {
        const cyclicReason = cyclicReasons.get(token.id);
        const isCyclic = Boolean(cyclicReason);
        const isActive = idx === activeIndex && !isCyclic;
        const optionClasses = [
          styles.autocompleteOption,
          isActive ? styles.autocompleteOptionActive : "",
          isCyclic ? styles.autocompleteOptionCyclic : "",
        ]
          .filter(Boolean)
          .join(" ");

        const optionBody = (
          <div
            key={token.id}
            id={`${listboxId}-opt-${idx}`}
            role="option"
            aria-selected={isActive}
            aria-disabled={isCyclic || undefined}
            className={optionClasses}
            onMouseEnter={() => {
              if (!isCyclic) onHoverIndex(idx);
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              if (!isCyclic) onSelectToken(token);
            }}
          >
            <div className={styles.autocompleteLeft}>
              <span className={`${styles.categoryDot} ${CATEGORY_DOT_CLASS[token.category]}`} aria-hidden="true" />
              <span className={`${styles.optionName} ${isCyclic ? styles.optionNameCyclic : ""}`}>
                {token.name}
              </span>
              <span className={styles.optionSub}>{token.subLabel}</span>
            </div>

            <div className={styles.optionRight}>
              {token.liveValue !== null ? (
                <span className={styles.optionValue}>{token.liveValue}</span>
              ) : null}
              {isCyclic ? (
                <span className={styles.cyclicWarnIcon} aria-hidden="true">
                  <QrewIcon name="alert" size={12} />
                </span>
              ) : null}
            </div>
          </div>
        );

        if (cyclicReason) {
          return (
            <Tooltip key={token.id} content={cyclicReason} placement="top">
              {optionBody}
            </Tooltip>
          );
        }

        return optionBody;
      })}
    </div>
  );
}
