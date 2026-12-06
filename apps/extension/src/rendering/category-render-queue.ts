import type { ExperimentalBookmark } from "../types/bookmark";

export function orderedBookmarks(rows: ExperimentalBookmark[]) {
  const unique = new Map<string, ExperimentalBookmark>();
  for (const row of rows)
    if (!unique.has(row.postId)) unique.set(row.postId, row);
  return [...unique.values()].sort(
    (a, b) =>
      b.discoveredAt - a.discoveredAt || a.postId.localeCompare(b.postId),
  );
}

// Work belongs to a single category generation. Results and errors from an old
// generation cannot update a later category, even if an initializer ignores abort.
export function categoryQueue<T>(
  rows: ExperimentalBookmark[],
  load: (row: ExperimentalBookmark, signal: AbortSignal) => Promise<T>,
  notify: (id: string, value: T | "loading" | "error") => void,
  concurrency = 2,
) {
  if (!Number.isInteger(concurrency) || concurrency < 1)
    throw new RangeError("Invalid concurrency");
  const controller = new AbortController();
  let next = 0,
    active = 0,
    limit = 0;
  function pump() {
    while (!controller.signal.aborted && active < concurrency && next < limit) {
      const row = rows[next++]!;
      active++;
      notify(row.postId, "loading");
      Promise.resolve()
        .then(() =>
          controller.signal.aborted ? undefined : load(row, controller.signal),
        )
        .then(
          (value) => {
            if (value !== undefined && !controller.signal.aborted)
              notify(row.postId, value);
          },
          () => {
            if (!controller.signal.aborted) notify(row.postId, "error");
          },
        )
        .finally(() => {
          active--;
          pump();
        });
    }
  }
  return {
    reveal(count: number) {
      limit = Math.min(rows.length, Math.max(limit, count));
      pump();
    },
    dispose() {
      controller.abort();
    },
  };
}
