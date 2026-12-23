"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uuidV7 } from "./uuid-v7";

/**
 * Manages a per-form-opening `Idempotency-Key` (UUIDv7) for money-recording mutations.
 *
 * - Generates one key when the form opens (`open === true`) and rotates it whenever the
 *   form closes/reopens, after a successful submit (`reset()`), or when the user edits
 *   the form after a failed submit (`markError()` + change in `formSnapshot`).
 * - Reuses the same key across retries of the exact same payload (e.g. double click or
 *   dropped connection).
 */
export function useIdempotencyKey(open: boolean, formSnapshot?: unknown) {
  const [key, setKey] = useState(() => uuidV7());
  const wasOpenRef = useRef(open);
  const errorSnapshotRef = useRef<string | null>(null);

  const serialized = formSnapshot === undefined ? "" : JSON.stringify(formSnapshot);

  useEffect(() => {
    if (open !== wasOpenRef.current) {
      wasOpenRef.current = open;
      errorSnapshotRef.current = null;
      setKey(uuidV7());
    }
  }, [open]);

  useEffect(() => {
    if (errorSnapshotRef.current !== null && serialized !== errorSnapshotRef.current) {
      errorSnapshotRef.current = null;
      setKey(uuidV7());
    }
  }, [serialized]);

  const reset = useCallback(() => {
    errorSnapshotRef.current = null;
    setKey(uuidV7());
  }, []);

  const markError = useCallback(() => {
    errorSnapshotRef.current = serialized;
  }, [serialized]);

  return { key, reset, markError };
}
