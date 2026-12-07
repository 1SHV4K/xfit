import samples from "../../../../tests/fixtures/sample-bookmarks.json";
import type { ExperimentalBookmark } from "../types/bookmark";
import { categories } from "../types/category";
import { extractPostId, normalizePostUrl } from "../utils/post-url";

export const legacyKey = "phase0.test-library.v1";
export const fixtureMode = import.meta.env.MODE === "fixture";
export const libraryKey = fixtureMode
  ? "phase0.fixture.v2"
  : "phase0.library.v2";
export type LegacyBookmark = Omit<
  ExperimentalBookmark,
  "originalUrl" | "normalizedUrl" | "source"
> & { url: string };
type Rows = ExperimentalBookmark[];
type Category = string | null;
export function getBookmarksByCategory(rows: Rows, category: Category) {
  return rows.filter((row) => row.categoryId === category);
}
function validateCategory(id: Category) {
  if (id !== null && !categories.some((c) => c.id === id))
    throw new Error("Unknown category.");
}
function record(
  url: string,
  categoryId: Category,
  source: ExperimentalBookmark["source"],
): ExperimentalBookmark {
  validateCategory(categoryId);
  return {
    originalUrl: url.trim(),
    normalizedUrl: normalizePostUrl(url),
    source,
    postId: extractPostId(url),
    categoryId,
    discoveredAt: Date.now(),
  };
}
export function fixtureRecords() {
  return samples.map((s) => record(s.url, s.categoryId, "fixture"));
}

// Copy forward. The v1 key stays available for recovery, including ambiguous sample collisions.
export function migrateLegacy(rows: LegacyBookmark[]) {
  return rows
    .filter(
      (row) =>
        !samples.some(
          (sample) =>
            sample.url === row.url && extractPostId(sample.url) === row.postId,
        ),
    )
    .map(({ url, ...row }) => {
      const reference = record(url, row.categoryId, "legacy");
      if (reference.postId !== row.postId)
        throw new Error("Legacy post ID differs from its URL.");
      return { ...reference, ...row };
    });
}
// A single instance in the worker serializes read/modify/write across tabs.
export function repository(
  read: () => Promise<Rows | undefined>,
  write: (rows: Rows) => Promise<void>,
  initialize: () => Promise<Rows> = async () => [],
) {
  let queue = Promise.resolve();
  function run(update?: (rows: Rows) => Rows) {
    const result = queue.then(async () => {
      const stored = await read();
      const initial = stored ?? (await initialize());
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
    saveBookmark: (
      url: string,
      categoryId: Category,
      title?: string,
      localOnly = false,
    ) =>
      run((rows) => {
        const next = record(
          url,
          categoryId,
          fixtureMode ? "fixture" : "manual",
        );
        if (localOnly) next.localOnly = true;
        const label = title?.trim();
        if (label) next.title = label.slice(0, 160);
        return rows.some((row) => row.postId === next.postId)
          ? rows.map((row) =>
              row.postId === next.postId
                ? {
                    ...row,
                    ...(next.localOnly ? { localOnly: true } : {}),
                    categoryId,
                    title: next.title ?? row.title,
                  }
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
