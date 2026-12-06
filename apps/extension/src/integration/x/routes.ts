export function isBookmarksPage(url: URL) {
  return (
    url.origin === "https://x.com" && /^\/i\/bookmarks\/?$/.test(url.pathname)
  );
}
