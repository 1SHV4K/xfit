import { hideElement } from "../../rendering/native-feed-renderer";

// Each binding owns its changes until replacement, All Bookmarks or route cleanup.
export class FeedVisibilityController {
  private release?: () => void;
  showCategoryFeed(feed: HTMLElement, rowsOnly: boolean) {
    this.restoreNativeVisibility();
    if (!rowsOnly || feed.matches("article")) {
      this.release = hideElement(feed);
      return;
    }
    const owned = new Map<HTMLElement, () => void>();
    function sync() {
      const rows = new Set(
        [...feed.querySelectorAll<HTMLElement>("article")].filter(
          (el) => !el.parentElement?.closest("article"),
        ),
      );
      for (const [el, restore] of owned)
        if (!rows.has(el)) {
          restore();
          owned.delete(el);
        }
      for (const row of rows)
        if (!owned.has(row)) owned.set(row, hideElement(row));
    }
    const observer = new MutationObserver(sync);
    observer.observe(feed, { childList: true, subtree: true });
    sync();
    this.release = () => {
      observer.disconnect();
      for (const restore of owned.values()) restore();
    };
  }
  restoreNativeVisibility() {
    this.release?.();
    this.release = undefined;
  }
}
