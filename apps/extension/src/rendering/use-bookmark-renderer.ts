import { useLayoutEffect } from "react";
import { FeedVisibilityController } from "../integration/x/feed-visibility-controller";

// One binding owns visibility for the entire time a custom category is open.
export function useBookmarkRenderer(
  feed: HTMLElement | null,
  rowsOnly: boolean,
  custom: boolean,
) {
  useLayoutEffect(() => {
    if (!feed || !custom) return;
    const path = location.pathname;
    const scrollY = window.scrollY;
    const controller = new FeedVisibilityController();
    controller.showCategoryFeed(feed, rowsOnly);
    return () => {
      controller.restoreNativeVisibility();
      if (feed.isConnected && location.pathname === path && feed.getClientRects().length)
        window.scrollTo({ top: scrollY, behavior: "instant" });
    };
  }, [feed, rowsOnly, custom]);
}
