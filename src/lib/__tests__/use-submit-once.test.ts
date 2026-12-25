import { describe, expect, it, vi } from "vitest";
import { UuidV7Schema } from "@/contracts";
import { createSubmitOnce } from "../use-submit-once";

const PAYMENT = { clientId: "c1", body: { amountMinor: 5000, currency: "BDT" } };
const dropped = () => Promise.reject(new Error("Connection dropped"));

/** Records the key of every request that really goes out. */
function recorder() {
  const keys: string[] = [];
  return {
    keys,
    ok: async (key: string) => {
      keys.push(key);
      return { id: key };
    },
    drop: (key: string) => {
      keys.push(key);
      return dropped();
    },
  };
}

describe("submitting a money form once", () => {
  describe("happy paths", () => {
    it("sends a UUIDv7 key and returns the record", async () => {
      const { send } = createSubmitOnce();
      const result = await send(PAYMENT, async (key) => ({ key }));
      expect(UuidV7Schema.safeParse(result?.key).success).toBe(true);
    });

    it("sends one request on a double click", async () => {
      const { send } = createSubmitOnce();
      let finish: (record: { id: string }) => void = () => {};
      const request = vi.fn(() => new Promise<{ id: string }>((resolve) => (finish = resolve)));

      const first = send(PAYMENT, request);
      const second = send(PAYMENT, request);
      finish({ id: "p1" });

      expect(await first).toEqual({ id: "p1" });
      expect(await second).toBeUndefined();
      expect(request).toHaveBeenCalledTimes(1);
    });

    it("uses a new key after a success, so the same payment can be recorded again", async () => {
      const { send } = createSubmitOnce();
      const { keys, ok } = recorder();
      await send(PAYMENT, ok);
      await send(PAYMENT, ok);
      expect(new Set(keys).size).toBe(2);
    });
  });

  describe("edge cases", () => {
    it("gives two opened forms with the same content different keys", async () => {
      const { keys, ok } = recorder();
      await createSubmitOnce().send(PAYMENT, ok);
      await createSubmitOnce().send(PAYMENT, ok);
      expect(new Set(keys).size).toBe(2);
    });

    it("goes back to the first key when an edit is undone, since that request may be stored", async () => {
      const { send } = createSubmitOnce();
      const { keys, drop } = recorder();
      const edited = { ...PAYMENT, body: { ...PAYMENT.body, amountMinor: 6000 } };
      await expect(send(PAYMENT, drop)).rejects.toThrow();
      await expect(send(edited, drop)).rejects.toThrow();
      await expect(send(PAYMENT, drop)).rejects.toThrow();
      expect(keys[2]).toBe(keys[0]);
      expect(keys[1]).not.toBe(keys[0]);
    });

    it("starts afresh when the form is opened again", async () => {
      const submitOnce = createSubmitOnce();
      const { keys, drop } = recorder();
      await expect(submitOnce.send(PAYMENT, drop)).rejects.toThrow();
      submitOnce.forget();
      await expect(submitOnce.send(PAYMENT, drop)).rejects.toThrow();
      expect(keys[1]).not.toBe(keys[0]);
    });
  });

  describe("error cases", () => {
    it("retries with the same key after a dropped connection", async () => {
      const { send } = createSubmitOnce();
      const { keys, ok, drop } = recorder();
      await expect(send(PAYMENT, drop)).rejects.toThrow("Connection dropped");
      await send(PAYMENT, ok);
      expect(keys[1]).toBe(keys[0]);
    });

    it("uses a new key when the person changes the form after an error", async () => {
      const { send } = createSubmitOnce();
      const { keys, ok, drop } = recorder();
      await expect(send(PAYMENT, drop)).rejects.toThrow();
      await send({ ...PAYMENT, clientId: "c2" }, ok);
      expect(keys[1]).not.toBe(keys[0]);
    });
  });
});
