import { describe, expect, it } from "vitest";
import {
  extractPostId,
  normalizePostUrl,
} from "../apps/extension/src/utils/post-url";
import {
  getBookmarksByCategory,
  repository,
  fixtureRecords,
  migrateLegacy,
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
      async () => fixtureRecords(),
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
    repo.saveBookmark(first.normalizedUrl + "?s=1", "ai"),
  ]);
  const reopened = await open().getBookmarks();
  expect(counts(reopened)).toEqual([1, 2, 1, 1]);
  expect(reopened[0]).toEqual({ ...first, categoryId: "ai" });
  await expect(
    repo.saveBookmark(first.normalizedUrl, "unknown"),
  ).rejects.toThrow();
  for (const row of rows) await repo.removeBookmark(row.postId);
  expect(await open().getBookmarks()).toEqual([]);
});

it("starts empty and preserves original permalink, ID and timestamps across moves", async () => {
  let stored: ExperimentalBookmark[] | undefined;
  const repo = repository(
    async () => stored,
    async (rows) => {
      stored = rows;
    },
  );
  expect(await repo.getBookmarks()).toEqual([]);
  const original =
    "https://www.twitter.com/Test_User/status/1899876543210123456?s=46&t=fixture";
  const [row] = await repo.saveBookmark(original, "programming");
  expect(row).toMatchObject({
    postId: "1899876543210123456",
    source: "manual",
    originalUrl: original,
    normalizedUrl: "https://x.com/Test_User/status/1899876543210123456",
  });
  await repo.saveBookmark(row.normalizedUrl, "ai");
  expect(await repo.moveBookmark(row.postId, null)).toEqual([
    { ...row, categoryId: null },
  ]);
  expect(extractPostId("https://x.com/i/web/status/1899876543210123456")).toBe(
    row.postId,
  );
  expect(() =>
    extractPostId("https://video.twimg.com/ext_tw_video/1899876543210123456"),
  ).toThrow();
});

it("excludes only exact known v1 sample pairs from the copy and leaves the archive intact", () => {
  const [sample] = fixtureRecords();
  const old = {
    url: sample.normalizedUrl,
    postId: sample.postId,
    categoryId: "ai",
    discoveredAt: 5,
  };
  const kept = {
    ...old,
    url: old.url.replace("/example/", "/OtherUser/"),
    title: "My title",
  };
  const input = [old, kept];
  expect(migrateLegacy(input)).toEqual([
    {
      originalUrl: kept.url,
      normalizedUrl: kept.url,
      postId: kept.postId,
      categoryId: "ai",
      source: "legacy",
      discoveredAt: 5,
      title: "My title",
    },
  ]);
  expect(input).toEqual([old, kept]);
});

it("retains local-only status across repeated saves and moves", async () => {
  let stored: ExperimentalBookmark[] = [];
  const repo = repository(
    async () => stored,
    async (rows) => {
      stored = rows;
    },
  );
  const url = "https://x.com/example/status/991";
  await repo.saveBookmark(url, "programming", undefined, true);
  await repo.saveBookmark(url, "ai");
  await repo.moveBookmark("991", null);
  expect(stored[0]?.localOnly).toBe(true);
  await repo.removeBookmark("991");
  expect(stored).toEqual([]);
});
