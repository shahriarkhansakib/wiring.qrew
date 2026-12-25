"use client";

import { useEffect, useState } from "react";
import { uuidV7 } from "./uuid-v7";

export interface SubmitOnce {
  /**
   * Runs `request` with the `Idempotency-Key` for `content`, which is everything the request sends.
   * Answers `undefined` without a request while one is still running (a double click).
   */
  send<T extends object>(
    content: unknown,
    request: (idempotencyKey: string) => Promise<T>,
  ): Promise<T | undefined>;
  /** Forgets every key, so the next request is a new record. */
  forget(): void;
}

/**
 * The rules that keep one opened form from recording money twice:
 * - the same content always goes out with the same key, so a retry after a dropped connection
 *   finds the record that was already made;
 * - changed content gets a key of its own, because Qrew refuses a key it saw with other content;
 * - after a success every key is new.
 */
export function createSubmitOnce(newKey: () => string = uuidV7): SubmitOnce {
  const keys = new Map<string, string>();
  let sending = false;

  return {
    async send(content, request) {
      if (sending) return undefined;
      sending = true;
      const signature = JSON.stringify(content);
      const key = keys.get(signature) ?? newKey();
      keys.set(signature, key);
      try {
        const result = await request(key);
        keys.clear();
        return result;
      } finally {
        sending = false;
      }
    },
    forget: () => keys.clear(),
  };
}

/** One `SubmitOnce` for a form that records money. Opening or closing the form starts afresh. */
export function useSubmitOnce(open: boolean): SubmitOnce["send"] {
  const [submitOnce] = useState(() => createSubmitOnce());
  useEffect(() => submitOnce.forget(), [open, submitOnce]);
  return submitOnce.send;
}
