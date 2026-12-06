import { resolveRenderer } from "./renderer-resolver";
import { FeedVisibilityController } from "../integration/x/feed-visibility-controller";
import { useMemo, useLayoutEffect, useState } from "react";
import type { ExperimentalBookmark } from "../types/bookmark";
import { diagnostic } from "../integration/x/diagnostics";
import { filterFixtureFeed } from "./native-feed-renderer";

export function useBookmarkRenderer(
  feed: HTMLElement | null,
  rowsOnly: boolean,
  selected: string | null,
  rows: ExperimentalBookmark[],
) {
  const [visible, setVisible] = useState<string[]>([]);
  const native =
    import.meta.env.MODE === "fixture" &&
    !!feed?.hasAttribute("data-fixture-native");
  useLayoutEffect(() => {
    if (!feed || selected === "all") return;
    if (native) {
      return filterFixtureFeed(
        feed,
        new Set(rows.map((row) => row.postId)),
        setVisible,
      );
    }
  }, [feed, native, selected, rows]);
  const hideFeed = selected !== "all" && !native;
  useLayoutEffect(() => {
    if (!feed || !hideFeed) return;
    const path = location.pathname;
    const scrollY = window.scrollY;
    const controller = new FeedVisibilityController();
    controller.showCategoryFeed(feed, rowsOnly);
    return () => {
      controller.restoreNativeVisibility();
      diagnostic("Native feed restored");
      if (
        feed.isConnected &&
        location.pathname === path &&
        feed.getClientRects().length
      )
        window.scrollTo({ top: scrollY, behavior: "instant" });
    };
  }, [feed, hideFeed, rowsOnly]);
  const missing = useMemo(
    () =>
      rows.filter(
        (row) =>
          resolveRenderer(
            {
              exclusiveFeed: !!feed,
              nativeFiltering: native,
              officialEmbedding: true,
            },
            visible.includes(row.postId),
          ) === "published-markup",
      ),
    [rows, visible, native, feed],
  );
  return { native, rendered: native ? visible : [], links: missing };
}
