import { expect, it, vi } from "vitest";
import { categoryQueue } from "../apps/extension/src/rendering/category-render-queue";

import type { ExperimentalBookmark } from "../apps/extension/src/types/bookmark";

const rows: ExperimentalBookmark[] = Array.from({ length: 7 }, (_, i) => ({
  postId: String(i + 1),
  discoveredAt: i,
  categoryId: null,
  source: "manual",
  normalizedUrl: "",
  originalUrl: "",
}));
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

it("appends incremental batches without duplicating existing rows", async () => {
  const seen: string[] = [];
  const notify = vi.fn();
  const q = categoryQueue<string>(
    rows.slice(0, 5),
    async (row) => {
      seen.push(row.postId);
      return "ok";
    },
    notify,
    2,
  );
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  q.reveal(5);
  await tick();
  await tick();
  await tick();
  expect(seen).toEqual(["1", "2", "3", "4", "5"]);
  q.append(rows.slice(3, 7));
  q.reveal(7);
  await tick();
  await tick();
  expect(seen).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  q.dispose();
});
