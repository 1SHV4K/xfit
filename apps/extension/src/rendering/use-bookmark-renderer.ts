import { useLayoutEffect, useState } from "react";
import type { ExperimentalBookmark } from "../types/bookmark";
import { diagnostic } from "../integration/x/diagnostics";
import { filterFixtureFeed, hideElement } from "./native-feed-renderer";

export function useBookmarkRenderer(
  feed: HTMLElement | null,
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
    const restore = hideElement(feed);
    return () => {
      restore();
      diagnostic("Native feed restored");
      if (
        feed.isConnected &&
        location.pathname === path &&
        feed.getClientRects().length
      )
        window.scrollTo({ top: scrollY, behavior: "instant" });
    };
  }, [feed, hideFeed]);
  const rendered = native ? visible : [];
  return {
    native,
    rendered,
    links: rows.filter((row) => !rendered.includes(row.postId)),
  };
}
