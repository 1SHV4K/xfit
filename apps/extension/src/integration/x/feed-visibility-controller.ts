import { hideElement } from "../../rendering/native-feed-renderer";
import { bumpDiagCounter, recordDiag } from "../../rendering/phase5-diagnostics";
import { selectors } from "./selectors";

function hasChromeOutsideArticles(el: HTMLElement) {
  return Array.from(
    el.querySelectorAll(
      selectors.surroundingControls +
        ',header,[role="tablist"],[role="tabpanel"],aside,footer,x-bookmark-library',
    ),
  ).some((node) => !node.closest("article"));
}

// Each binding owns its changes until replacement, All Bookmarks or route cleanup.
export class FeedVisibilityController {
  private release?: () => void;
  showCategoryFeed(feed: HTMLElement, rowsOnly: boolean) {
    this.restoreNativeVisibility();
    bumpDiagCounter("suppressions");
    if (
      !rowsOnly ||
      feed.matches("article") ||
      (feed.matches('[aria-label="Timeline: Bookmarks" i]') &&
        !hasChromeOutsideArticles(feed))
    ) {
      const restore = hideElement(feed);
      this.release = () => {
        restore();
        recordDiag("suppression:restore", { rowsOnly: false, target: "feed" });
      };
      recordDiag("suppression:show", { rowsOnly: false, target: "feed" });
      return;
    }
    const owned = new Map<HTMLElement, () => void>();
    function hasAncestorIn(el: HTMLElement, set: Set<HTMLElement>) {
      for (let p = el.parentElement; p && p !== feed; p = p.parentElement) {
        if (set.has(p)) return true;
      }
      return false;
    }
    function sync() {
      const targets = new Set<HTMLElement>();
      for (const container of feed.querySelectorAll<HTMLElement>(
        '[aria-label="Timeline: Bookmarks" i], section[role="region"], section',
      )) {
        if (
          container.closest("article,x-bookmark-library") ||
          hasChromeOutsideArticles(container)
        )
          continue;
        if (
          container.querySelector(
            'article,[role="progressbar"],[data-testid="cellInnerDiv"]',
          ) ||
          parseFloat(getComputedStyle(container).minHeight) > 0
        ) {
          targets.add(container);
        }
      }
      for (const el of feed.querySelectorAll<HTMLElement>(
        'article,[role="progressbar"],[data-testid="cellInnerDiv"]',
      )) {
        if (
          el.closest("x-bookmark-library") ||
          el.parentElement?.closest("article") ||
          hasAncestorIn(el, targets)
        )
          continue;
        targets.add(el);
      }
      for (const [el, restore] of owned)
        if (!targets.has(el)) {
          restore();
          owned.delete(el);
        }
      for (const target of targets)
        if (!owned.has(target)) owned.set(target, hideElement(target));
    }
    const observer = new MutationObserver(sync);
    observer.observe(feed, { childList: true, subtree: true });
    sync();
    recordDiag("suppression:show", {
      rowsOnly: true,
      hiddenTargets: owned.size,
    });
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
