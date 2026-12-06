import samples from "../../../../tests/fixtures/sample-bookmarks.json";
import type { ExperimentalBookmark } from "../types/bookmark";
import { categories } from "../types/category";
import { extractPostId, normalizePostUrl } from "../utils/post-url";

export const libraryKey = "phase0.test-library.v1";
type Rows = ExperimentalBookmark[];
type Category = string | null;
export function getBookmarksByCategory(rows: Rows, category: Category) {
  return rows.filter((row) => row.categoryId === category);
}
function validateCategory(id: Category) {
  if (id !== null && !categories.some((c) => c.id === id))
    throw new Error("Unknown category.");
}
function record(url: string, categoryId: Category): ExperimentalBookmark {
  validateCategory(categoryId);
  return {
    url: normalizePostUrl(url),
    postId: extractPostId(url),
    categoryId,
    discoveredAt: Date.now(),
  };
}
// A single instance in the worker serializes read/modify/write across tabs.
export function repository(
  read: () => Promise<Rows | undefined>,
  write: (rows: Rows) => Promise<void>,
) {
  let queue = Promise.resolve();
  function run(update?: (rows: Rows) => Rows) {
    const result = queue.then(async () => {
      const stored = await read();
      const initial = stored ?? samples.map((s) => record(s.url, s.categoryId));
      const rows = update ? update(initial) : initial;
      if (update || !stored) await write(rows);
      return rows;
    });
    queue = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  return {
    getBookmarks: () => run(),
    saveBookmark: (url: string, categoryId: Category, title?: string) =>
      run((rows) => {
        const next = record(url, categoryId);
        const label = title?.trim();
        if (label) next.title = label.slice(0, 160);
        return rows.some((row) => row.postId === next.postId)
          ? rows.map((row) =>
              row.postId === next.postId
                ? { ...row, categoryId, title: next.title ?? row.title }
                : row,
            )
          : [...rows, next];
      }),
    moveBookmark: (postId: string, categoryId: Category) =>
      run((rows) => {
        validateCategory(categoryId);
        if (!rows.some((row) => row.postId === postId))
          throw new Error("Local reference no longer exists.");
        return rows.map((row) =>
          row.postId === postId ? { ...row, categoryId } : row,
        );
      }),
    removeBookmark: (postId: string) =>
      run((rows) => rows.filter((row) => row.postId !== postId)),
  };
}
