"use client";

import React from "react";
import { Button, Tooltip } from "@/components/ui";
import { FORMULA_FUNCTIONS } from "./ops/formula-tokens";
import styles from "./FormulaBar.module.css";

interface FormulaKeypadProps {
  canUndo: boolean;
  canRedo: boolean;
  hasDraft: boolean;
  onInsertText: (text: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onBackspace: () => void;
  onDeleteToken: () => void;
  onClear: () => void;
}

const DIGIT_KEYS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", "."] as const;
const ARITHMETIC_KEYS = ["+", "-", "*", "/", "(", ")", ","] as const;
const COMPARISON_KEYS = ["<", "<=", ">", ">=", "==", "!="] as const;

export function FormulaKeypad({
  canUndo,
  canRedo,
  hasDraft,
  onInsertText,
  onUndo,
  onRedo,
  onBackspace,
  onDeleteToken,
  onClear,
}: FormulaKeypadProps) {
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className={styles.keypadPanel} role="toolbar" aria-label="Formula keypad and functions">
      <div className={styles.keypadTopRow}>
        <div className={styles.keypadGroup}>
          <span className={styles.keypadDivider}>Functions</span>
          {FORMULA_FUNCTIONS.map((fn) => (
            <Tooltip key={fn.name} content={`${fn.signature} — ${fn.description}`} placement="top">
              <Button
                size="sm"
                variant="secondary"
                className={styles.keyButton}
                onMouseDown={keepFocus}
                onClick={() => onInsertText(fn.insertText)}
              >
                {fn.insertText}
              </Button>
            </Tooltip>
          ))}
        </div>

        <div className={styles.keypadGroup}>
          <Button
            size="sm"
            variant="ghost"
            disabled={!canUndo}
            onMouseDown={keepFocus}
            onClick={onUndo}
            title="Undo formula edit"
          >
            Undo
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!canRedo}
            onMouseDown={keepFocus}
            onClick={onRedo}
            title="Redo formula edit"
          >
            Redo
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!hasDraft}
            onMouseDown={keepFocus}
            onClick={onBackspace}
            title="Backspace"
          >
            Bksp
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!hasDraft}
            onMouseDown={keepFocus}
            onClick={onDeleteToken}
            title="Delete preceding token or word"
          >
            Del Token
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!hasDraft}
            onMouseDown={keepFocus}
            onClick={onClear}
            title="Clear formula input"
          >
            Clear
          </Button>
        </div>
      </div>

      <div className={styles.keypadGrid}>
        {DIGIT_KEYS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant="outline"
            className={styles.keyButton}
            onMouseDown={keepFocus}
            onClick={() => onInsertText(key)}
          >
            {key}
          </Button>
        ))}
        {ARITHMETIC_KEYS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant="secondary"
            className={styles.keyButton}
            onMouseDown={keepFocus}
            onClick={() => onInsertText(key)}
          >
            {key}
          </Button>
        ))}
        {COMPARISON_KEYS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant="ghost"
            className={styles.keyButton}
            onMouseDown={keepFocus}
            onClick={() => onInsertText(key)}
          >
            {key}
          </Button>
        ))}
      </div>
    </div>
  );
}
