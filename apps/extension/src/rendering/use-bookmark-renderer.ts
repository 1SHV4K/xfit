import { watchNativeCategory, type FeedMode } from "./native-category";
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
  validateNative: boolean,
) {
  const [visible, setVisible] = useState<string[]>([]);
  const [scan, setScan] = useState<{
    feed: HTMLElement;
    rows: ExperimentalBookmark[];
    safe: boolean;
    ids: string[];
  }>();
  const fixtureNative =
    import.meta.env.MODE === "fixture" &&
    !!feed?.hasAttribute("data-fixture-native");
  useLayoutEffect(() => {
    if (!feed || selected === "all") return;
    if (validateNative)
      return watchNativeCategory(feed, rows, rowsOnly, (ids, safe) =>
        setScan({ feed, rows, ids, safe }),
      );
    if (fixtureNative) {
      return filterFixtureFeed(
        feed,
        new Set(rows.map((row) => row.postId)),
        setVisible,
      );
    }
  }, [feed, rowsOnly, fixtureNative, validateNative, selected, rows]);
  const scanned = scan?.feed === feed && scan?.rows === rows;
  const native = validateNative ? scanned && !!scan?.safe : fixtureNative;
  const mode: FeedMode =
    selected === "all"
      ? "all-native"
      : !feed
        ? "unavailable"
        : native
          ? "native-category"
          : "preview-category";
  const hideFeed = selected !== "all" && !native && !validateNative;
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
              publishedMarkup: true,
            },
            visible.includes(row.postId),
          ) === "published-markup",
      ),
    [rows, visible, native, feed],
  );
  // Native mode follows X row order. Historical previews are an explicit alternate view.
  return {
    mode,
    native,
    rendered: native ? (validateNative ? scan!.ids : visible) : [],
    links: validateNative && (native || !scanned) ? [] : missing,
  };
}
