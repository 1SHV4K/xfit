import { nativeCapabilities } from "../integration/x/capabilities";
import {
  watchNativeCategory,
  type NativeSummary,
  type FeedMode,
} from "./native-category";

import { FeedVisibilityController } from "../integration/x/feed-visibility-controller";
import { useMemo, useLayoutEffect, useEffect, useState, useRef } from "react";
import type { PostIdentity } from "./native-row-discovery";
import { diagnostic } from "../integration/x/diagnostics";
import { filterFixtureFeed } from "./native-feed-renderer";
import {
  diagIsolationMode,
  isDiagEnabled,
  observeFeedForDiagnostics,
  recordDiag,
  subscribeDiag,
  trackPresenceTransition,
} from "./phase5-diagnostics";

export function useBookmarkRenderer(
  feed: HTMLElement | null,
  rowsOnly: boolean,
  selected: string | null,
  rows: PostIdentity[],
  validateNative: boolean,
  total: number,
  selectedLabel = selected === "all" ? "all" : selected === null ? "uncategorized" : "custom",
) {
  const [visible, setVisible] = useState<string[]>([]);
  const [diagTick, setDiagTick] = useState(0);
  useEffect(() => subscribeDiag(() => setDiagTick((n) => n + 1)), []);
  const isolationMode = diagIsolationMode();
  const diagActive = isDiagEnabled();
  const transition = useMemo(
    () => ({ feed, selected, validateNative, rowsOnly, isolationMode }),
    [feed, selected, validateNative, rowsOnly, isolationMode, diagTick],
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
  const watcher = useRef<ReturnType<typeof watchNativeCategory> | undefined>(undefined);
  useEffect(() => {
    if (!feed || !diagActive) return;
    return observeFeedForDiagnostics(feed);
  }, [feed, diagActive]);
  useLayoutEffect(() => {
    if (!feed || selected === "all" || isolationMode === "A") return;
    if (validateNative) {
      const restored = previousHidden.current;
      previousHidden.current = false;
      const release = watchNativeCategory(
        feed,
        rows,
        total,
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
      watcher.current = release;
      return () => {
        watcher.current = undefined;
        previousHidden.current = release.dispose();
      };
    }
  }, [transition]);
  useLayoutEffect(() => { watcher.current?.update(rows, total); }, [rows, total, transition]);
  useLayoutEffect(() => {
    if (feed && selected !== "all" && !validateNative && fixtureNative) {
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
    total,
    selected,
    rows,
  ]);
  const scanned = scan?.transition === transition;
  const native = validateNative
    ? scanned && nativeCapabilities(scan?.summary).exclusiveFeedSupported
    : fixtureNative;
  const mode: FeedMode =
    selected === "all" || isolationMode === "A"
      ? "all-native"
      : !feed
        ? "unavailable"
        : native
          ? "native-category"
          : validateNative
            ? "unavailable"
            : "preview-category";
  const hideFeed =
    selected !== "all" &&
    !native &&
    !validateNative &&
    !["A", "B", "C", "D"].includes(isolationMode);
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
  const lastLoggedMode = useRef("");
  useEffect(() => {
    if (!diagActive) return;
    const sig = JSON.stringify([
      mode,
      selectedLabel,
      validateNative,
      hideFeed,
      isolationMode,
      scanned ? scan?.summary.reason : null,
      scanned ? scan?.summary.matchingRows : 0,
      scanned ? scan?.summary.presentedRows : 0,
      scanned ? scan?.summary.viewportMatches : 0,
    ]);
    if (lastLoggedMode.current !== sig) {
      lastLoggedMode.current = sig;
      recordDiag("renderer:mode", {
        mode,
        selected: selectedLabel,
        validateNative,
        hideFeed,
        isolationMode,
        feedConnected: !!feed?.isConnected,
        rowsOnly,
        reason: scanned ? (scan?.summary.reason ?? null) : null,
        matchingRows: scanned ? (scan?.summary.matchingRows ?? 0) : 0,
        presentedRows: scanned ? (scan?.summary.presentedRows ?? 0) : 0,
        viewportMatches: scanned ? (scan?.summary.viewportMatches ?? 0) : 0,
      });
    }
    trackPresenceTransition({
      selected: selectedLabel,
      mode,
      matchingRows: scanned ? (scan?.summary.matchingRows ?? 0) : 0,
      presentedRows: scanned ? (scan?.summary.presentedRows ?? 0) : 0,
      viewportMatches: scanned ? (scan?.summary.viewportMatches ?? 0) : 0,
      reason: scanned ? (scan?.summary.reason ?? null) : null,
    });
  }, [
    diagActive,
    mode,
    selectedLabel,
    validateNative,
    hideFeed,
    isolationMode,
    feed,
    rowsOnly,
    scanned,
    scan,
  ]);
  // Native mode follows X row order. Historical previews are an explicit alternate view.
  return {
    mode,
    failed: failure === transition,
    scan: scanned ? scan : undefined,
    native,
    rendered: native ? (validateNative ? scan!.ids : visible) : [],
  };
}
