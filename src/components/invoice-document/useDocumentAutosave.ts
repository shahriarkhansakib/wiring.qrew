"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Autosave for a document with optimistic locking, shared by the template builder and the
 * invoice editor. One request at a time; edits made meanwhile are saved next with the new
 * `lockVersion`. It never hands a saved document back to the screen as its state: the caller
 * takes only what the server derives (`lockVersion`, `computed`, `problems`).
 */

export type AutosaveStatus = "idle" | "pending" | "saving" | "saved" | "failed" | "conflict";

export interface AutosaveSnapshot {
  status: AutosaveStatus;
  /** Why the last save failed; `null` otherwise. */
  error: unknown;
  /** There are edits the server does not have yet. */
  dirty: boolean;
}

export interface DocumentAutosaverOptions<TPayload, TResult extends { lockVersion: number }> {
  lockVersion: number;
  save: (payload: TPayload, lockVersion: number) => Promise<TResult>;
  /** `isLatest` is false when newer edits are already waiting to be saved. */
  onSaved?: (result: TResult, meta: { isLatest: boolean }) => void;
  delayMs?: number;
}

export interface DocumentAutosaver<TPayload, TResult extends { lockVersion: number }> {
  /** Queue the newest state of the document. */
  schedule(payload: TPayload): void;
  /** Save what is waiting now. `true` when the server has everything. */
  flush(): Promise<boolean>;
  getLockVersion(): number;
  getSnapshot(): AutosaveSnapshot;
  subscribe(listener: () => void): () => void;
  configure(handlers: Pick<DocumentAutosaverOptions<TPayload, TResult>, "save" | "onSaved">): void;
}

export const AUTOSAVE_DELAY_MS = 800;

/**
 * Saving again can never succeed: someone else saved, issued, voided or archived it. Templates
 * and invoices name their stale-draft `409` differently.
 */
const CONFLICT_CODES: ReadonlySet<unknown> = new Set([
  "STALE_LOCK_VERSION",
  "INVOICE_VERSION_CONFLICT",
  "INVOICE_NOT_DRAFT",
  "INVOICE_NOT_ISSUED",
  "INVOICE_ALREADY_VOID",
  "RECORD_ARCHIVED",
]);

export const isStaleDocument = (error: unknown): boolean =>
  CONFLICT_CODES.has((error as { code?: unknown } | null)?.code);

export function createDocumentAutosaver<TPayload, TResult extends { lockVersion: number }>(
  options: DocumentAutosaverOptions<TPayload, TResult>,
): DocumentAutosaver<TPayload, TResult> {
  const delayMs = options.delayMs ?? AUTOSAVE_DELAY_MS;
  let { save, onSaved, lockVersion } = options;
  let waiting: { payload: TPayload } | null = null;
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let snapshot: AutosaveSnapshot = { status: "idle", error: null, dirty: false };
  const listeners = new Set<() => void>();

  function publish(status: AutosaveStatus, error: unknown = null) {
    snapshot = { status, error, dirty: waiting !== null || status === "saving" };
    listeners.forEach((listener) => listener());
  }

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  async function drain() {
    while (waiting !== null && snapshot.status !== "conflict") {
      const { payload }: { payload: TPayload } = waiting;
      waiting = null;
      publish("saving");
      try {
        const result = await save(payload, lockVersion);
        lockVersion = result.lockVersion;
        onSaved?.(result, { isLatest: waiting === null });
      } catch (error) {
        // Newer edits replace the payload that failed; either way nothing is lost.
        waiting ??= { payload };
        clearTimer();
        publish(isStaleDocument(error) ? "conflict" : "failed", error);
        return;
      }
    }
    publish("saved");
  }

  function start(): Promise<void> {
    clearTimer();
    if (running) return running;
    if (waiting === null || snapshot.status === "conflict") return Promise.resolve();
    running = drain().finally(() => {
      running = null;
    });
    return running;
  }

  return {
    schedule(payload) {
      waiting = { payload };
      if (snapshot.status === "conflict") {
        publish("conflict", snapshot.error);
        return;
      }
      clearTimer();
      timer = setTimeout(() => void start(), delayMs);
      publish(running ? "saving" : "pending");
    },
    async flush() {
      await start();
      // An edit can land between the last request and its cleanup.
      if (waiting !== null && snapshot.status !== "failed") await start();
      return waiting === null && running === null;
    },
    getLockVersion: () => lockVersion,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    configure(handlers) {
      save = handlers.save;
      onSaved = handlers.onSaved;
    },
  };
}

const leaving = new Map<string, Promise<unknown>>();

/**
 * Settles once an editor that was left has finished saving this document. Wait for it before
 * loading the document again, or the load can return the text from before those saves.
 */
export async function whenDocumentSaved(key: string): Promise<void> {
  await leaving.get(key);
}

/** Saves what is waiting for an editor that is going away. The tab still asks before closing. */
export function saveOnLeave(
  autosaver: Pick<DocumentAutosaver<never, { lockVersion: number }>, "flush" | "getSnapshot">,
  key: string | undefined,
  onUnsaved: () => void,
): Promise<void> {
  const unsaved = autosaver.getSnapshot().dirty;
  const warn = (event: BeforeUnloadEvent) => event.preventDefault();
  const tab = typeof window === "undefined" ? null : window;
  if (unsaved) tab?.addEventListener("beforeunload", warn);
  const done = autosaver.flush().then((saved) => {
    tab?.removeEventListener("beforeunload", warn);
    if (!saved) onUnsaved();
  });
  if (key) {
    leaving.set(key, done);
    void done.then(() => {
      if (leaving.get(key) === done) leaving.delete(key);
    });
  }
  return done;
}

export interface UseDocumentAutosaveOptions<TPayload, TResult extends { lockVersion: number }>
  extends DocumentAutosaverOptions<TPayload, TResult> {
  /** Names the document for `whenDocumentSaved`. */
  documentKey?: string;
  /** The screen was left and the last edits could not be saved. */
  onLeaveUnsaved?: () => void;
}

/**
 * The autosaver for one mounted editor. To reload after a conflict, remount the editor with the
 * fresh document (change its `key`). Leaving the screen saves what is waiting; closing the tab
 * with unsaved edits asks first.
 */
export function useDocumentAutosave<TPayload, TResult extends { lockVersion: number }>(
  options: UseDocumentAutosaveOptions<TPayload, TResult>,
) {
  const [autosaver] = useState(() => createDocumentAutosaver(options));
  const onLeaveUnsaved = useRef(options.onLeaveUnsaved);
  const snapshot = useSyncExternalStore(
    autosaver.subscribe,
    autosaver.getSnapshot,
    autosaver.getSnapshot,
  );

  useEffect(() => {
    autosaver.configure({ save: options.save, onSaved: options.onSaved });
    onLeaveUnsaved.current = options.onLeaveUnsaved;
  });

  const { documentKey } = options;
  useEffect(
    () => () => {
      void saveOnLeave(autosaver, documentKey, () => onLeaveUnsaved.current?.());
    },
    [autosaver, documentKey],
  );

  useEffect(() => {
    if (!snapshot.dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [snapshot.dirty]);

  return {
    ...snapshot,
    schedule: autosaver.schedule,
    flush: autosaver.flush,
    getLockVersion: autosaver.getLockVersion,
  };
}
