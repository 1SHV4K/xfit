import type { ExperimentalBookmark } from "../types/bookmark";
import { findBookmarksPageContainer } from "../integration/x/page-adapter";
import { detectPageContext } from "../integration/x/history-adapter";
import { discoverRows, rowBoundary } from "./native-row-discovery";

import { virtualCell, VirtualPresentation } from "./native-virtual-layout";

export type FeedMode =
  "all-native" | "native-category" | "preview-category" | "unavailable";
export function inspectNative(
  feed: HTMLElement | null,
  assigned: ExperimentalBookmark[],
) {
  const column = findBookmarksPageContainer();
  const context = detectPageContext(new URL(location.href), column).context;
  const rows = discoverRows(column, assigned);
  const rejected: Record<string, number> = {};
  const count = (reason: string) => {
    rejected[reason] = (rejected[reason] ?? 0) + 1;
  };
  const identityReasons: Record<string, number> = {};
  const hide = new Set<HTMLElement>();
  const matched = new Set<string>();
  const cells = rows.map((r) => virtualCell(r.article, feed));
  const list = cells.find(Boolean)?.list ?? null;
  const commonList = !!list && cells.every((c) => c?.list === list);
  const knownCells = new Set(cells.map((c) => c?.cell));
  const extraContent =
    list &&
    Array.from(list.children).some(
      (el) =>
        !knownCells.has(el as HTMLElement) &&
        !el.matches('[hidden],[aria-hidden="true"]') &&
        (!!el.textContent?.trim() ||
          !!el.querySelector("article,button,input,a[href],img,video") ||
          el.matches("article,button,input,a[href],img,video")),
    );
  const virtual = commonList && !extraContent;
  const keepCells: HTMLElement[] = [];
  let accepted = 0,
    matchingVideos = 0;
  for (const [index, row] of rows.entries()) {
    if (row.identityReason)
      identityReasons[row.identityReason] =
        (identityReasons[row.identityReason] ?? 0) + 1;
    const cell = cells[index];
    const boundary =
      virtual && cell
        ? { node: cell.cell, reason: null }
        : cell
          ? {
              node: null,
              reason: extraContent
                ? "virtual list has other content"
                : "virtual cells span different boundaries",
            }
          : rowBoundary(row.article, feed);
    if (boundary.reason || !boundary.node)
      count(boundary.reason ?? "row boundary unresolved");
    else accepted++;
    const first = row.match && !matched.has(row.match);
    if (first && row.match) {
      matched.add(row.match);
      matchingVideos += row.videos;
      if (cell) keepCells.push(cell.cell);
    } else if (boundary.node) hide.add(boundary.node);
  }
  let hiddenAncestor = false;
  for (let el = feed; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || el.hidden)
      hiddenAncestor = true;
  }
  const identities = rows.filter((row) => row.resolved).length;
  const reason =
    context !== "history-bookmarks"
      ? "Bookmarks context unconfirmed"
      : !feed?.isConnected
        ? "native feed boundary unavailable"
        : !rows.length
          ? "no native articles found"
          : hiddenAncestor
            ? "feed or ancestor hidden by site"
            : rows.some(
                  (r) =>
                    r.match &&
                    !r.article.checkVisibility({
                      visibilityProperty: true,
                      opacityProperty: true,
                    }),
                )
              ? "matching article or ancestor hidden by site"
              : (Object.keys(rejected)[0] ??
                (identities !== rows.length
                  ? "primary timestamp unresolved"
                  : null));
  const host = column?.querySelector("x-bookmark-library");
  const summary = {
    virtualLayout: virtual,
    reason,
    context,
    hostConnected: !!host?.isConnected,
    hostVisible:
      host?.checkVisibility({
        visibilityProperty: true,
        opacityProperty: true,
      }) ?? false,
    visibleArticles: rows.filter((r) => r.article.checkVisibility()).length,
    ownedHiddenNodes: 0,
    feedConnected: !!feed?.isConnected,
    feedVisible: feed?.checkVisibility() ?? false,
    candidateArticles: rows.length,
    acceptedRows: accepted,
    rejectedRows: rows.length - accepted,
    rejectionCounts: rejected,
    identityReasons,
    resolvedPrimaryIds: identities,
    unresolvedPrimaryIds: rows.length - identities,
    savedReferences: assigned.length,
    stringReferenceIds: assigned.filter(
      (r) => typeof r.postId === "string" && /^[1-9]\d{0,19}$/.test(r.postId),
    ).length,
    matchingRows: matched.size,
    missingReferences: assigned.length - matched.size,
    videos: rows.reduce((n, r) => n + r.videos, 0),
    matchingVideos,
  };
  return {
    summary,
    hide,
    matched,
    rows,
    list: virtual ? list : null,
    keepCells,
  };
}
export type NativeSummary = ReturnType<typeof inspectNative>["summary"];

export function watchNativeCategory(
  feed: HTMLElement,
  assigned: ExperimentalBookmark[],
  rowsOnly: boolean,
  report: (
    ids: string[],
    summary: NativeSummary,
    beforeFiltering: { feedVisible: boolean; visibleArticles: number },
  ) => void,
) {
  let hiddenCount = 0;
  const presentation = new VirtualPresentation();
  let last = "";
  let beforeFiltering:
    { feedVisible: boolean; visibleArticles: number } | undefined;
  function sync() {
    presentation.measure();
    const { summary, hide, matched, rows, list, keepCells } = inspectNative(
      feed,
      assigned,
    );
    beforeFiltering ??= {
      feedVisible: summary.feedVisible,
      visibleArticles: summary.visibleArticles,
    };
    if (summary.reason) {
      hide.clear();
      if (summary.context === "history-bookmarks" && feed.isConnected) {
        if (rowsOnly)
          for (const { article } of rows) {
            if (feed.contains(article)) hide.add(article);
          }
        else hide.add(feed);
      }
    }
    presentation.apply(
      summary.reason ? null : list,
      summary.reason ? [] : keepCells,
      hide,
    );
    hiddenCount = hide.size;
    summary.ownedHiddenNodes = hiddenCount;
    summary.visibleArticles = rows.filter((r) =>
      r.article.checkVisibility(),
    ).length;
    summary.feedVisible = feed.checkVisibility();
    const signature = JSON.stringify([summary, ...matched]);
    if (last !== signature) {
      last = signature;
      report([...matched], summary, beforeFiltering);
    }
  }
  const observer = new MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          record.type !== "attributes" ||
          !["class", "style"].includes(record.attributeName ?? "") ||
          !(record.target instanceof Element) ||
          !record.target.parentElement?.closest("article"),
      )
    )
      sync();
  });
  observer.observe(feed, {
    childList: true,
    subtree: true,
    attributeFilter: [
      "href",
      "class",
      "style",
      "role",
      "data-testid",
      "hidden",
      "aria-hidden",
    ],
  });
  sync();
  return () => {
    observer.disconnect();
    presentation.clear();
    return hiddenCount > 0;
  };
}
