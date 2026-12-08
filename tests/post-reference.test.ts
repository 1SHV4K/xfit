import { describe, expect, it } from "vitest";
import {
  extractPostId,
  normalizePostUrl,
} from "../apps/extension/src/utils/post-url";
import { isBookmarksPage } from "../apps/extension/src/integration/x/routes";

describe("post references", () => {
  it("preserves string IDs and drops tracking", () => {
    const url = "https://twitter.com/test/status/90071992547409931?s=2#abc";
    expect(normalizePostUrl(url)).toBe(
      "https://x.com/test/status/90071992547409931",
    );
    expect(extractPostId(url)).toBe("90071992547409931");
  });
  it("accepts canonical i/web permalinks", () =>
    expect(
      extractPostId("https://x.com/i/web/status/1899876543210123456"),
    ).toBe("1899876543210123456"));
  it.each([
    "https://video.twimg.com/ext_tw_video/1899876543210123456",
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
