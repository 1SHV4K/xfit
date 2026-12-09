import { hideElement } from "../../rendering/native-feed-renderer";
import { bumpDiagCounter, recordDiag } from "../../rendering/phase5-diagnostics";

// Each binding owns its changes until replacement, All Bookmarks or route cleanup.
export class FeedVisibilityController {
  private release?: () => void;
  showCategoryFeed(feed: HTMLElement, rowsOnly: boolean) {
    this.restoreNativeVisibility();
    bumpDiagCounter("suppressions");
    if (!rowsOnly || feed.matches("article")) {
      const restore = hideElement(feed);
      this.release = () => {
        restore();
        recordDiag("suppression:restore", { rowsOnly: false, target: "feed" });
      };
      recordDiag("suppression:show", { rowsOnly: false, target: "feed" });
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
    recordDiag("suppression:show", { rowsOnly: true, hiddenArticles: owned.size });
    this.release = () => {
      observer.disconnect();
      const restoredCount = owned.size;
      for (const restore of owned.values()) restore();
      recordDiag("suppression:restore", { rowsOnly: true, restoredCount });
    };
  }
  restoreNativeVisibility() {
    if (this.release) {
      bumpDiagCounter("restorations");
      this.release();
      this.release = undefined;
    }
  }
}
