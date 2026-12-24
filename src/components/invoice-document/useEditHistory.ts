"use client";

import { useState } from "react";
import {
  canRedo,
  canUndo,
  createHistory,
  DEFAULT_HISTORY_LIMIT,
  pushHistory,
  redoHistory,
  replacePresent,
  rewriteHistory,
  undoHistory,
  type HistoryState,
} from "./ops/history";

/**
 * Undo history for everything one screen edits, kept by the screen so it survives its tabs.
 * `undo` and `redo` return the value they land on, or `null` when there is no step.
 */
export function useEditHistory<T>(initial: () => T) {
  const [history, setHistory] = useState(() => createHistory(initial()));

  const step = (next: HistoryState<T>): T | null => {
    if (next === history) return null;
    setHistory(next);
    return next.present;
  };

  return {
    value: history.present,
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    /** `group` names the place being typed in, so typing there is one step. */
    push: (next: T, group?: string) =>
      setHistory((h) => pushHistory(h, next, DEFAULT_HISTORY_LIMIT, group)),
    replace: (update: (present: T) => T) =>
      setHistory((h) => replacePresent(h, update(h.present))),
    /** Applies `update` to every step and returns the value it leaves on the screen. */
    rewrite: (update: (value: T) => T): T => {
      const next = rewriteHistory(history, update);
      setHistory(next);
      return next.present;
    },
    undo: () => step(undoHistory(history)),
    redo: () => step(redoHistory(history)),
  };
}
