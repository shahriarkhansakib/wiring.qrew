import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTOSAVE_DELAY_MS,
  createDocumentAutosaver,
  saveOnLeave,
  whenDocumentSaved,
} from "../useDocumentAutosave";

interface Saved {
  lockVersion: number;
}

/** A save the test resolves or rejects by hand. */
function controlledSave() {
  const calls: {
    payload: string;
    lockVersion: number;
    ok: () => void;
    fail: (error: unknown) => void;
  }[] = [];
  const save = (payload: string, lockVersion: number) =>
    new Promise<Saved>((resolve, reject) => {
      calls.push({
        payload,
        lockVersion,
        ok: () => resolve({ lockVersion: lockVersion + 1 }),
        fail: reject,
      });
    });
  return { calls, save };
}

const wait = () => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createDocumentAutosaver", () => {
  describe("happy paths", () => {
    it("saves once after the pause, with only the newest edit", async () => {
      const { calls, save } = controlledSave();
      const autosaver = createDocumentAutosaver({ lockVersion: 3, save });

      autosaver.schedule("a");
      autosaver.schedule("ab");
      expect(autosaver.getSnapshot()).toMatchObject({ status: "pending", dirty: true });
      await wait();
      expect(calls.map((c) => [c.payload, c.lockVersion])).toEqual([["ab", 3]]);

      calls[0]!.ok();
      await settle();
      expect(autosaver.getSnapshot()).toMatchObject({ status: "saved", dirty: false });
      expect(autosaver.getLockVersion()).toBe(4);
    });

    it("sends one request at a time, then the edits made meanwhile with the new lockVersion", async () => {
      const { calls, save } = controlledSave();
      const latest: boolean[] = [];
      const autosaver = createDocumentAutosaver({
        lockVersion: 0,
        save,
        onSaved: (_result, meta) => latest.push(meta.isLatest),
      });

      autosaver.schedule("a");
      await wait();
      autosaver.schedule("b");
      autosaver.schedule("c");
      await wait();
      expect(calls).toHaveLength(1);

      calls[0]!.ok();
      await settle();
      expect(calls[1]).toMatchObject({ payload: "c", lockVersion: 1 });
      calls[1]!.ok();
      await settle();
      expect(latest).toEqual([false, true]);
      expect(autosaver.getSnapshot().status).toBe("saved");
    });
  });

  describe("edge cases", () => {
    it("flush saves what is waiting without the pause, as leaving the screen does", async () => {
      const { calls, save } = controlledSave();
      const autosaver = createDocumentAutosaver({ lockVersion: 0, save });

      autosaver.schedule("a");
      const flushed = autosaver.flush();
      expect(calls).toHaveLength(1);
      autosaver.schedule("b");
      calls[0]!.ok();
      await settle();
      calls[1]!.ok();

      await expect(flushed).resolves.toBe(true);
      expect(calls[1]!.payload).toBe("b");
    });

    it("holds a reload of the document until the edits left behind are saved", async () => {
      const { calls, save } = controlledSave();
      const autosaver = createDocumentAutosaver({ lockVersion: 0, save });
      const unsaved = vi.fn();
      autosaver.schedule("a");
      await wait();
      autosaver.schedule("b");
      void saveOnLeave(autosaver, "doc", unsaved);
      let loaded = false;
      void whenDocumentSaved("doc").then(() => {
        loaded = true;
      });

      calls[0]!.ok();
      await settle();
      expect(loaded).toBe(false);
      calls[1]!.ok();
      await settle();
      expect(loaded).toBe(true);
      expect(unsaved).not.toHaveBeenCalled();
    });

    it("flush does nothing when there is nothing to save", async () => {
      const { calls, save } = controlledSave();
      const autosaver = createDocumentAutosaver({ lockVersion: 0, save });

      await expect(autosaver.flush()).resolves.toBe(true);
      expect(calls).toHaveLength(0);
    });
  });

  describe("error cases", () => {
    it.each(["STALE_LOCK_VERSION", "INVOICE_VERSION_CONFLICT"])("stops on %s and never saves over the other draft", async (code) => {
      const { calls, save } = controlledSave();
      const autosaver = createDocumentAutosaver({ lockVersion: 0, save });

      autosaver.schedule("a");
      await wait();
      calls[0]!.fail({ code });
      await settle();
      expect(autosaver.getSnapshot()).toMatchObject({ status: "conflict", dirty: true });

      autosaver.schedule("b");
      await wait();
      await expect(autosaver.flush()).resolves.toBe(false);
      expect(calls).toHaveLength(1);
    });

    it("keeps the edits after a failed save and saves them on retry", async () => {
      const { calls, save } = controlledSave();
      const autosaver = createDocumentAutosaver({ lockVersion: 0, save });

      autosaver.schedule("a");
      await wait();
      calls[0]!.fail(new Error("offline"));
      await settle();
      expect(autosaver.getSnapshot()).toMatchObject({ status: "failed", dirty: true });
      await wait();
      expect(calls).toHaveLength(1);

      const retried = autosaver.flush();
      expect(calls[1]).toMatchObject({ payload: "a", lockVersion: 0 });
      calls[1]!.ok();
      await expect(retried).resolves.toBe(true);
      expect(autosaver.getSnapshot()).toMatchObject({ status: "saved", dirty: false });
    });
  });
});
