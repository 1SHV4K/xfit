import { expect, it, vi } from "vitest";
import { categoryQueue } from "../apps/extension/src/rendering/category-render-queue";
import {
  acceptIsolatedEmbedResult,
  isValidEmbedRequest,
  validateHttpsOrigin,
} from "../apps/extension/src/rendering/isolated-embed-client";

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

it("validates isolated embed origins, requests and bounded frame messages", () => {
  expect(validateHttpsOrigin("https://embed.example.pages.dev/path")).toBe(
    "https://embed.example.pages.dev",
  );
  expect(validateHttpsOrigin("http://127.0.0.1:8788")).toBeNull();
  expect(validateHttpsOrigin("javascript:alert(1)")).toBeNull();

  const requestId = "12345678-1234-4123-8123-1234567890ab";
  expect(
    isValidEmbedRequest({
      type: "render",
      requestId,
      postId: "1546621144358391808",
      theme: "dark",
    }),
  ).toBe(true);
  expect(
    isValidEmbedRequest({
      type: "render",
      requestId,
      postId: "1546621144358391808",
      theme: "dark",
      extra: true,
    }),
  ).toBe(false);

  const win = {} as Window;
  const origin = "https://embed.example.pages.dev";
  expect(
    acceptIsolatedEmbedResult(
      {
        origin,
        source: win,
        data: { type: "rendered", requestId, height: 420 },
      } as unknown as MessageEvent,
      origin,
      win,
      requestId,
    ),
  ).toEqual({ state: "rendered", height: 420 });
  expect(
    acceptIsolatedEmbedResult(
      {
        origin: "null",
        source: win,
        data: { type: "rendered", requestId, height: 420 },
      } as unknown as MessageEvent,
      origin,
      win,
      requestId,
    ),
  ).toBeNull();
  expect(
    acceptIsolatedEmbedResult(
      {
        origin,
        source: win,
        data: { type: "rendered", requestId, height: 99999 },
      } as unknown as MessageEvent,
      origin,
      win,
      requestId,
    ),
  ).toBeNull();
});
