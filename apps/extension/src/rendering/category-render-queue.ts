import type { ExperimentalBookmark } from "../types/bookmark";

export const INITIAL_POST_COUNT = 5;
export const POST_BATCH_SIZE = 5;
export const PREFETCH_REMAINING_POSTS = 2;

export interface CategoryFeedState {
  libraryId: string;
  categoryId: string;
  totalReferences: number;
  availablePostCount: number;
  presentedPostCount: number;
  pendingPostCount: number;
  isInitialLoading: boolean;
  isLoadingMore: boolean;
  hasMoreAvailable: boolean;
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
  const queueRows = [...rows];
  const seen = new Set(queueRows.map((row) => row.postId));
  let next = 0,
    active = 0,
    limit = 0;
  function pump() {
    while (!controller.signal.aborted && active < concurrency && next < limit) {
      const row = queueRows[next++]!;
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
    append(moreRows: ExperimentalBookmark[]) {
      if (controller.signal.aborted) return;
      for (const row of moreRows) {
        if (!seen.has(row.postId)) {
          seen.add(row.postId);
          queueRows.push(row);
        }
      }
      limit = Math.min(queueRows.length, limit);
      pump();
    },
    reveal(count: number) {
      limit = Math.min(queueRows.length, Math.max(limit, count));
      pump();
    },
    dispose() {
      controller.abort();
    },
  };
}
