import { findAnchors, findBookmarksPageContainer } from "./page-adapter";

export function trackPage(
  mount: (host: HTMLElement, feed: HTMLElement | null) => () => void,
) {
  let current:
    | { host: HTMLElement; feed: HTMLElement | null; dispose: () => void }
    | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function clear() {
    if (!current) return;
    current.dispose();
    current.host.remove();
    current = undefined;
  }
  const observer = new MutationObserver(() => {
    timer ??= setTimeout(refresh, 30);
  });
  function refresh() {
    timer = undefined;
    observer.disconnect();
    const column = findBookmarksPageContainer();
    const anchors = column && findAnchors(column);
    if (!anchors) clear();
    else if (
      !current ||
      current.host.parentElement !== anchors.parent ||
      current.feed !== anchors.feed ||
      (anchors.before !== current.host &&
        current.host.nextElementSibling !== anchors.before)
    ) {
      clear();
      const host = document.createElement("x-bookmark-library");
      anchors.parent.insertBefore(
        host,
        anchors.before?.isConnected ? anchors.before : null,
      );
      try {
        current = {
          host,
          feed: anchors.feed,
          dispose: mount(host, anchors.feed),
        };
      } catch (error) {
        host.remove();
        console.error("Bookmark library mount failed", error);
      }
    }
    // Observe direct replacements along the ancestry and structure within the column.
    const target =
      column ??
      document.querySelector("main") ??
      document.querySelector("#react-root") ??
      document.body;
    observer.observe(target, {
      childList: true,
      subtree: true,
      attributeFilter: ["aria-label", "role", "data-testid"],
    });
    for (let el = target.parentElement; el; el = el.parentElement)
      observer.observe(el, { childList: true });
  }
  refresh();
  return () => {
    clearTimeout(timer);
    observer.disconnect();
    clear();
  };
}
