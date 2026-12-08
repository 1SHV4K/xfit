import { nativeCapabilities } from "../integration/x/capabilities";
import {
  watchNativeCategory,
  type NativeSummary,
  type FeedMode,
} from "./native-category";
import { resolveRenderer } from "./renderer-resolver";
import { FeedVisibilityController } from "../integration/x/feed-visibility-controller";
import { useMemo, useLayoutEffect, useState, useRef } from "react";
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
  const transition = useMemo(
    () => ({ feed, selected, rows, validateNative, rowsOnly }),
    [feed, selected, rows, validateNative, rowsOnly],
  );
  const [failure, setFailure] = useState<typeof transition>();
  const previousHidden = useRef(false);
  const [scan, setScan] = useState<{
    transition: typeof transition;
    summary: NativeSummary;
    ids: string[];
    beforeFiltering: { feedVisible: boolean; visibleArticles: number };
    previousHidden: boolean;
  }>();
  const fixtureNative =
    import.meta.env.MODE === "fixture" &&
    !!feed?.hasAttribute("data-fixture-native");
  useLayoutEffect(() => {
    if (!feed || selected === "all") return;
    if (validateNative) {
      const restored = previousHidden.current;
      previousHidden.current = false;
      const release = watchNativeCategory(
        feed,
        rows,
        rowsOnly,
        (ids, summary, beforeFiltering) => {
          setFailure(undefined);
          setScan({
            transition,
            ids,
            summary,
            beforeFiltering,
            previousHidden: restored,
          });
        },
        () => {
          setScan(undefined);
          setFailure(transition);
        },
      );
      return () => {
        previousHidden.current = release();
      };
    }
    if (fixtureNative) {
      return filterFixtureFeed(
        feed,
        new Set(rows.map((row) => row.postId)),
        setVisible,
      );
    }
  }, [
    transition,
    feed,
    rowsOnly,
    fixtureNative,
    validateNative,
    selected,
    rows,
  ]);
  const scanned = scan?.transition === transition;
  const native = validateNative
    ? scanned && nativeCapabilities(scan?.summary).exclusiveFeedSupported
    : fixtureNative;
  const mode: FeedMode =
    selected === "all"
      ? "all-native"
      : !feed
        ? "unavailable"
        : native
          ? "native-category"
          : validateNative
            ? "unavailable"
            : "preview-category";
  const hideFeed = selected !== "all" && !native && !validateNative;
  useLayoutEffect(() => {
    if (!feed || !hideFeed) return;
    const path = location.pathname;
    const scrollY = window.scrollY;
    const controller = new FeedVisibilityController();
    controller.showCategoryFeed(feed, rowsOnly);
    return () => {
      previousHidden.current = true;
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
    failed: failure === transition,
    scan: scanned ? scan : undefined,
    native,
    rendered: native ? (validateNative ? scan!.ids : visible) : [],
    links: validateNative ? [] : missing,
  };
}
