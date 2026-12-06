export function isBookmarksPage(url: URL) {
  return (
    url.origin === "https://x.com" && /^\/i\/bookmarks\/?$/.test(url.pathname)
  );
}

export function isHistoryPage(url: URL) {
  return (
    url.origin === "https://x.com" && /^\/i\/history\/?$/.test(url.pathname)
  );
}
