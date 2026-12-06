import { describe, expect, it } from "vitest";
import {
  extractPostId,
  normalizePostUrl,
} from "../apps/extension/src/utils/post-url";
import {
  getBookmarksByCategory,
  repository,
} from "../apps/extension/src/storage/experimental.repository";
import type { ExperimentalBookmark } from "../apps/extension/src/types/bookmark";
import { isBookmarksPage } from "../apps/extension/src/integration/x/routes";

describe("post references", () => {
  it("preserves string IDs and drops tracking", () => {
    const url = "https://twitter.com/test/status/90071992547409931?s=2#abc";
    expect(normalizePostUrl(url)).toBe(
      "https://x.com/test/status/90071992547409931",
    );
    expect(extractPostId(url)).toBe("90071992547409931");
  });
  it.each([
    "http://x.com/a/status/1",
    "https://x.com.evil/a/status/1",
    "https://x.com@evil.com/a/status/1",
    "https://x.com/a/status/1/photo/1",
    "https://x.com/a/status/no",
    "https://x.com/a/../a/status/1",
    "https://x.com/home",
    "javascript:alert(1)",
  ])("rejects %s", (url) => expect(() => normalizePostUrl(url)).toThrow());
});
it("matches the exact bookmarks route", () => {
  expect(isBookmarksPage(new URL("https://x.com/i/bookmarks/?q=1"))).toBe(true);
  for (const url of [
    "https://x.com/home",
    "https://other.com/i/bookmarks",
    "https://x.com/i/bookmarks/folder",
  ])
    expect(isBookmarksPage(new URL(url))).toBe(false);
});
it("seeds once, persists moves and preserves five IDs across concurrent duplicate saves", async () => {
  let stored: ExperimentalBookmark[] | undefined;
  const open = () =>
    repository(
      async () => structuredClone(stored),
      async (rows) => {
        stored = structuredClone(rows);
      },
    );
  const repo = open();
  const counts = (rows: ExperimentalBookmark[]) =>
    ["programming", "ai", "startups", null].map(
      (id) => getBookmarksByCategory(rows, id).length,
    );
  const rows = await repo.getBookmarks();
  expect(counts(rows)).toEqual([2, 1, 1, 1]);
  const first = rows[0];
  await Promise.all([
    repo.moveBookmark(first.postId, "ai"),
    repo.saveBookmark(first.url + "?s=1", "ai"),
  ]);
  const reopened = await open().getBookmarks();
  expect(counts(reopened)).toEqual([1, 2, 1, 1]);
  expect(reopened[0]).toEqual({ ...first, categoryId: "ai" });
  await expect(repo.saveBookmark(first.url, "unknown")).rejects.toThrow();
  for (const row of rows) await repo.removeBookmark(row.postId);
  expect(await open().getBookmarks()).toEqual([]);
});
