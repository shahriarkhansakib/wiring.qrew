"use client";

import React, { useCallback, useId, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Alert, Badge, Button, Input } from "@/components/ui";
import type { TokenId } from "@/lib/formula";
import { FormulaAutocomplete } from "./FormulaAutocomplete";
import { FormulaKeypad } from "./FormulaKeypad";
import {
  applyAutocompleteToken,
  backspaceAtCursor,
  deleteTokenOrWordBeforeCursor,
  filterAutocompleteTokens,
  formatTokenReference,
  getAutocompleteContext,
  insertAtCursor,
} from "./ops/formula-editing";
import type { FormulaTokenItem } from "./ops/formula-tokens";
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  syncExternalHistory,
  undoHistory,
} from "./ops/history";
import styles from "./FormulaBar.module.css";

export interface FormulaBarHandle {
  insertToken: (name: string) => void;
  focus: () => void;
}

interface FormulaBarProps {
  ref?: React.Ref<FormulaBarHandle>;
  canEditFormulas: boolean;
  targetKey: string | null;
  targetLabel: string | null;
  draft: string;
  parseError: string | null;
  tokens: readonly FormulaTokenItem[];
  cyclicReasons: ReadonlyMap<TokenId, string>;
  onChangeDraft: (value: string) => void;
  onCommit: () => void;
  onClearSelection: () => void;
}

export function FormulaBar({
  ref,
  canEditFormulas,
  targetKey,
  targetLabel,
  draft,
  parseError,
  tokens,
  cyclicReasons,
  onChangeDraft,
  onCommit,
  onClearSelection,
}: FormulaBarProps) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionRef = useRef<{ start: number; end: number }>({
    start: draft.length,
    end: draft.length,
  });

  const [prevTargetKey, setPrevTargetKey] = useState<string | null>(targetKey);
  const [draftHistory, setDraftHistory] = useState(() => createHistory(draft));
  const [selection, setSelection] = useState<{ start: number; end: number }>({
    start: draft.length,
    end: draft.length,
  });
  const [autocompleteDismissed, setAutocompleteDismissed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [keypadOpen, setKeypadOpen] = useState(true);

  if (prevTargetKey !== targetKey) {
    setPrevTargetKey(targetKey);
    setDraftHistory(createHistory(draft));
    setSelection({ start: draft.length, end: draft.length });
    setAutocompleteDismissed(false);
    setActiveIndex(0);
  } else if (!Object.is(draftHistory.present, draft)) {
    setDraftHistory((prev) => syncExternalHistory(prev, draft));
  }

  const restoreCursor = useCallback((cursor: number) => {
    selectionRef.current = { start: cursor, end: cursor };
    setSelection({ start: cursor, end: cursor });
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  }, []);

  const applyDraftEdit = useCallback(
    (nextValue: string, nextCursor: number) => {
      setDraftHistory((prev) => pushHistory(prev, nextValue));
      setAutocompleteDismissed(false);
      setActiveIndex(0);
      onChangeDraft(nextValue);
      restoreCursor(nextCursor);
    },
    [onChangeDraft, restoreCursor],
  );

  const syncSelectionFromInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const next = {
      start: el.selectionStart ?? draft.length,
      end: el.selectionEnd ?? draft.length,
    };
    selectionRef.current = next;
    setSelection(next);
  }, [draft.length]);

  const insertTextAtCursor = useCallback(
    (text: string) => {
      const { start, end } = selectionRef.current;
      const res = insertAtCursor(draft, start, end, text);
      applyDraftEdit(res.value, res.cursor);
    },
    [draft, applyDraftEdit],
  );

  useImperativeHandle(
    ref,
    () => ({
      insertToken: (name: string) => {
        if (!targetLabel) return;
        insertTextAtCursor(formatTokenReference(name));
      },
      focus: () => {
        inputRef.current?.focus();
      },
    }),
    [targetLabel, insertTextAtCursor],
  );

  const autocompleteCtx = useMemo(() => {
    if (!targetLabel || autocompleteDismissed) return { active: false as const };
    return getAutocompleteContext(draft, selection.start);
  }, [targetLabel, autocompleteDismissed, draft, selection.start]);

  const filteredTokens = useMemo(() => {
    if (!autocompleteCtx.active) return [];
    return filterAutocompleteTokens(tokens, autocompleteCtx.query);
  }, [autocompleteCtx, tokens]);

  const showAutocomplete = autocompleteCtx.active && filteredTokens.length > 0;
  const clampedActiveIndex =
    filteredTokens.length > 0 ? Math.min(activeIndex, filteredTokens.length - 1) : 0;

  const handleSelectAutocomplete = useCallback(
    (token: FormulaTokenItem) => {
      if (!autocompleteCtx.active) return;
      if (cyclicReasons.has(token.id)) return;
      const res = applyAutocompleteToken(draft, autocompleteCtx, token.name);
      applyDraftEdit(res.value, res.cursor);
    },
    [autocompleteCtx, cyclicReasons, draft, applyDraftEdit],
  );

  const handleUndo = useCallback(() => {
    if (!canUndo(draftHistory)) return;
    const next = undoHistory(draftHistory);
    setDraftHistory(next);
    onChangeDraft(next.present);
    restoreCursor(next.present.length);
  }, [draftHistory, onChangeDraft, restoreCursor]);

  const handleRedo = useCallback(() => {
    if (!canRedo(draftHistory)) return;
    const next = redoHistory(draftHistory);
    setDraftHistory(next);
    onChangeDraft(next.present);
    restoreCursor(next.present.length);
  }, [draftHistory, onChangeDraft, restoreCursor]);

  const handleBackspace = useCallback(() => {
    const { start, end } = selectionRef.current;
    const res = backspaceAtCursor(draft, start, end);
    applyDraftEdit(res.value, res.cursor);
  }, [draft, applyDraftEdit]);

  const handleDeleteToken = useCallback(() => {
    const { start, end } = selectionRef.current;
    const res = deleteTokenOrWordBeforeCursor(draft, start, end);
    applyDraftEdit(res.value, res.cursor);
  }, [draft, applyDraftEdit]);

  const handleClear = useCallback(() => {
    applyDraftEdit("", 0);
  }, [applyDraftEdit]);

  if (!canEditFormulas) return null;

  return (
    <div className={styles.formulaWrap}>
      <div className={styles.formulaBar}>
        <span className={styles.formulaFx}>fx</span>
        {targetLabel ? (
          <span className={styles.formulaTargetBadge}>{targetLabel}</span>
        ) : (
          <Badge variant="neutral">Select a formula cell</Badge>
        )}

        <div className={styles.inputAnchor}>
          <Input
            ref={inputRef}
            size="sm"
            containerClassName={styles.formulaInputWrap}
            className={styles.formulaInput}
            value={draft}
            disabled={!targetLabel}
            placeholder={
              targetLabel
                ? "Enter expression (e.g. [Qty] * [Unit Price]) or type [ to autocomplete"
                : "Click a calculated column, row amount, charge, or total"
            }
            aria-label="Formula expression"
            aria-autocomplete={targetLabel ? "list" : undefined}
            aria-expanded={showAutocomplete ? true : undefined}
            aria-controls={showAutocomplete ? listboxId : undefined}
            aria-activedescendant={
              showAutocomplete ? `${listboxId}-opt-${clampedActiveIndex}` : undefined
            }
            spellCheck={false}
            autoComplete="off"
            onSelect={syncSelectionFromInput}
            onClick={syncSelectionFromInput}
            onKeyUp={syncSelectionFromInput}
            onChange={(e) => {
              const cursor = e.target.selectionStart ?? e.target.value.length;
              selectionRef.current = { start: cursor, end: cursor };
              setSelection({ start: cursor, end: cursor });
              setDraftHistory((prev) => pushHistory(prev, e.target.value));
              setAutocompleteDismissed(false);
              setActiveIndex(0);
              onChangeDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (showAutocomplete) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIndex((prev) => (prev + 1) % filteredTokens.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIndex((prev) => (prev - 1 + filteredTokens.length) % filteredTokens.length);
                  return;
                }
                if (e.key === "Tab" || e.key === "Enter") {
                  const chosen = filteredTokens[clampedActiveIndex];
                  if (chosen && !cyclicReasons.has(chosen.id)) {
                    e.preventDefault();
                    handleSelectAutocomplete(chosen);
                    return;
                  }
                  if (e.key === "Tab") {
                    e.preventDefault();
                    return;
                  }
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setAutocompleteDismissed(true);
                  return;
                }
              }

              if (e.key === "Enter") {
                e.preventDefault();
                onCommit();
              } else if (e.key === "Escape") {
                e.preventDefault();
                onClearSelection();
              }
            }}
          />

          {showAutocomplete ? (
            <FormulaAutocomplete
              listboxId={listboxId}
              items={filteredTokens}
              activeIndex={clampedActiveIndex}
              cyclicReasons={cyclicReasons}
              onHoverIndex={setActiveIndex}
              onSelectToken={handleSelectAutocomplete}
            />
          ) : null}
        </div>

        {targetLabel ? (
          <div className={styles.barActions}>
            <Button
              size="sm"
              variant="ghost"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setKeypadOpen((v) => !v)}
              aria-expanded={keypadOpen}
            >
              {keypadOpen ? "Hide keypad" : "Keypad"}
            </Button>
            <Button size="sm" variant="primary" onClick={onCommit}>
              Apply
            </Button>
          </div>
        ) : null}
      </div>

      {targetLabel && keypadOpen ? (
        <FormulaKeypad
          canUndo={canUndo(draftHistory)}
          canRedo={canRedo(draftHistory)}
          hasDraft={draft.length > 0}
          onInsertText={insertTextAtCursor}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onBackspace={handleBackspace}
          onDeleteToken={handleDeleteToken}
          onClear={handleClear}
        />
      ) : null}

      {parseError ? <Alert variant="danger" title="Formula error" description={parseError} /> : null}
    </div>
  );
}
