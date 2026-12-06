import { expect, it, vi } from "vitest";
import {
  categoryQueue,
  orderedBookmarks,
} from "../apps/extension/src/rendering/category-render-queue";
import { resolveRenderer } from "../apps/extension/src/rendering/renderer-resolver";
import type { ExperimentalBookmark } from "../apps/extension/src/types/bookmark";

const rows: ExperimentalBookmark[] = Array.from({ length: 7 }, (_, i) => ({
  postId: String(i + 1),
  discoveredAt: i,
  categoryId: null,
  source: "manual",
  normalizedUrl: "",
  originalUrl: "",
}));
it("deduplicates and preserves deterministic newest-first order", () => {
  expect(orderedBookmarks([...rows, rows[0]!]).map((r) => r.postId)).toEqual([
    "7",
    "6",
    "5",
    "4",
    "3",
    "2",
    "1",
  ]);
});
it("limits concurrent loads, isolates failures and cancels stale work", async () => {
  const tasks: Array<{
    done: (value: string) => void;
    fail: () => void;
    signal: AbortSignal;
  }> = [];
  const notify = vi.fn();
  const queue = categoryQueue<string>(
    rows,
    (_, signal) =>
      new Promise((done, fail) => tasks.push({ done, fail, signal })),
    notify,
  );
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  queue.reveal(4);
  await tick();
  expect(tasks).toHaveLength(2);
  tasks[0]!.fail();
  tasks[1]!.done("ok");
  await tick();
  expect(tasks).toHaveLength(4);
  expect(notify).toHaveBeenCalledWith("1", "error");
  tasks[2]!.done("ok");
  tasks[3]!.done("ok");
  await tick();
  expect(tasks).toHaveLength(4);
  queue.reveal(7);
  await tick();
  expect(tasks).toHaveLength(6);
  queue.dispose();
  expect(tasks[4]!.signal.aborted).toBe(true);
  tasks[4]!.done("stale");
  await tick();
  expect(tasks).toHaveLength(6);
  expect(notify).not.toHaveBeenCalledWith("5", "stale");
});
it("requires a safe boundary and uses native matching only when supported", () => {
  const caps = {
    exclusiveFeed: true,
    nativeFiltering: true,
    officialEmbedding: true,
  };
  expect(resolveRenderer(caps, true)).toBe("native");
  expect(resolveRenderer(caps, false)).toBe("published-markup");
  expect(resolveRenderer({ ...caps, exclusiveFeed: false }, true)).toBe(
    "unavailable",
  );
  expect(resolveRenderer({ ...caps, officialEmbedding: false }, false)).toBe(
    "unavailable",
  );
});
