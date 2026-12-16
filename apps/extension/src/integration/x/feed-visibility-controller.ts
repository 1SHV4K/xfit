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
    if (
      !rowsOnly ||
      feed.matches("article") ||
      (feed.matches('[aria-label="Timeline: Bookmarks" i]') &&
        !hasChromeOutsideArticles(feed))
    ) {
      this.release = hideElement(feed);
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
    this.release = () => {
      observer.disconnect();
      for (const restore of owned.values()) restore();
    };
  }
  restoreNativeVisibility() {
    if (this.release) {
      this.release();
      this.release = undefined;
    }
  }
}

function hideElement(el: HTMLElement) {
  // Hiding a native timeline does not silence a playing HTML video.
  for (const media of el.querySelectorAll<HTMLMediaElement>("video,audio"))
    if (!media.paused) media.pause();
  const display = el.style.getPropertyValue("display");
  const priority = el.style.getPropertyPriority("display");
  const ownedAttribute = "data-xbm-owned-display";
  el.setAttribute(ownedAttribute, "");
  el.style.setProperty("display", "none", "important");
  return () => {
    const currentDisplay = el.style.getPropertyValue("display");
    const currentPriority = el.style.getPropertyPriority("display");
    el.removeAttribute(ownedAttribute);
    if (
      currentDisplay === "none" &&
      currentPriority === "important"
    )
      el.style.setProperty("display", display, priority);
  };
}
