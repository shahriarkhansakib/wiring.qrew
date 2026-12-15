/**
 * Runs uploads one at a time, in the order they were queued, across batches and retries.
 * `pending()` counts items queued or running, so the 20 image limit can include them.
 * A failing `run` never stops the items behind it.
 */
export interface UploadQueue<T> {
  pending(): number;
  /** Swaps the function that uploads one item, for the render that has the latest state. */
  setRunner(run: (item: T) => Promise<void>): void;
  enqueue(items: readonly T[]): Promise<void>;
}

export function createUploadQueue<T>(initialRun: (item: T) => Promise<void>): UploadQueue<T> {
  let run = initialRun;
  let chain: Promise<void> = Promise.resolve();
  let pending = 0;
  return {
    pending: () => pending,
    setRunner(next) {
      run = next;
    },
    enqueue(items) {
      pending += items.length;
      chain = chain.then(async () => {
        for (const item of items) {
          try {
            await run(item);
          } catch {
            // The caller reports failures per item; the rest of the queue goes on.
          } finally {
            pending -= 1;
          }
        }
      });
      return chain;
    },
  };
}
