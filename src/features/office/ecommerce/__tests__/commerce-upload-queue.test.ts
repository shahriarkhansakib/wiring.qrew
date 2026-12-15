import { describe, expect, it } from "vitest";
import { createUploadQueue } from "../commerce-upload-queue";
import { planUploads } from "../commerce-product-images-helpers";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const tick = () => new Promise<void>((done) => setTimeout(done, 0));

describe("upload queue", () => {
  describe("happy paths", () => {
    it("runs two batches one after another, in order", async () => {
      const log: string[] = [];
      let running = 0;
      let maxRunning = 0;
      const queue = createUploadQueue<string>(async (name) => {
        running += 1;
        maxRunning = Math.max(maxRunning, running);
        log.push(`start ${name}`);
        await tick();
        log.push(`end ${name}`);
        running -= 1;
      });

      await Promise.all([queue.enqueue(["a", "b"]), queue.enqueue(["c"])]);

      expect(maxRunning).toBe(1);
      expect(log).toEqual(["start a", "end a", "start b", "end b", "start c", "end c"]);
      expect(queue.pending()).toBe(0);
    });

    it("counts queued and running items as pending", async () => {
      const gate = deferred();
      const queue = createUploadQueue<string>(() => gate.promise);
      const done = queue.enqueue(["a", "b", "c"]);
      expect(queue.pending()).toBe(3);
      gate.resolve();
      await done;
      expect(queue.pending()).toBe(0);
    });
  });

  describe("edge cases", () => {
    it("runs a retry after the items already queued, not alongside them", async () => {
      const order: string[] = [];
      const gate = deferred();
      const queue = createUploadQueue<string>(async (name) => {
        order.push(`start ${name}`);
        if (name === "a") await gate.promise;
        order.push(`end ${name}`);
      });
      const first = queue.enqueue(["a"]);
      const retry = queue.enqueue(["failed-file"]);
      await tick();
      expect(order).toEqual(["start a"]);
      gate.resolve();
      await Promise.all([first, retry]);
      expect(order).toEqual(["start a", "end a", "start failed-file", "end failed-file"]);
    });

    it("keeps the 20 image cap across batches by counting what is still pending", async () => {
      const gate = deferred();
      const queue = createUploadQueue<File>(() => gate.promise);
      const file = (name: string) => new File([new Uint8Array(10)], name, { type: "image/jpeg" });

      const first = planUploads([file("1.jpg"), file("2.jpg")], 18);
      const running = queue.enqueue(first.accepted);
      const second = planUploads([file("3.jpg")], 18 + queue.pending());

      expect(first.accepted).toHaveLength(2);
      expect(second.accepted).toHaveLength(0);
      expect(second.rejected).toEqual(["3.jpg: a product can have at most 20 images."]);
      gate.resolve();
      await running;
    });
  });

  describe("runner swap", () => {
    it("uses the latest runner for items queued after the swap", async () => {
      const seen: string[] = [];
      const queue = createUploadQueue<string>(async () => {
        seen.push("old");
      });
      queue.setRunner(async (name) => {
        seen.push(`new ${name}`);
      });
      await queue.enqueue(["a"]);
      expect(seen).toEqual(["new a"]);
    });
  });

  describe("error cases", () => {
    it("goes on with the next item after a failure and still settles", async () => {
      const done: string[] = [];
      const queue = createUploadQueue<string>(async (name) => {
        if (name === "bad") throw new Error("upload failed");
        done.push(name);
      });
      await queue.enqueue(["a", "bad", "b"]);
      expect(done).toEqual(["a", "b"]);
      expect(queue.pending()).toBe(0);
    });
  });
});
