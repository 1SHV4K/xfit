import type { PostIdentity } from "./native-row-discovery";
import { findBookmarksPageContainer } from "../integration/x/page-adapter";
import { detectPageContext } from "../integration/x/history-adapter";
import { discoverRows, relevantRowMutation, rowBoundary } from "./native-row-discovery";

import { virtualCell, RowPresentation } from "./native-virtual-layout";

export type FeedMode =
  "all-native" | "native-category" | "preview-category" | "unavailable";
export function inspectNative(
  feed: HTMLElement | null,
  assigned: PostIdentity[],
  total = assigned.length,
  presentation?: RowPresentation,
) {
  const column = findBookmarksPageContainer();
  const context = detectPageContext(new URL(location.href), column).context;
  const rows = discoverRows(feed ?? column, assigned);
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
                    !presentation?.hides(r.article) &&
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
    savedReferences: total,
    stringReferenceIds: assigned.filter(
      (r) => typeof r.postId === "string" && /^[1-9]\d{0,19}$/.test(r.postId),
    ).length,
    matchingRows: matched.size,
    missingReferences: Math.max(0, total - matched.size),
    videos: rows.reduce((n, r) => n + r.videos, 0),
    matchingVideos,
  };
  return {
    summary,
    hide,
    matched,
    rows,
  };
}
export type NativeSummary = ReturnType<typeof inspectNative>["summary"];

export function watchNativeCategory(
  feed: HTMLElement,
  assigned: PostIdentity[],
  total: number,
  report: (
    ids: string[],
    summary: NativeSummary,
    beforeFiltering: { feedVisible: boolean; visibleArticles: number },
  ) => void,
  onFailure: () => void,
) {
  let hiddenCount = 0;
  const presentation = new RowPresentation();
  let last = "";
  let beforeFiltering:
    { feedVisible: boolean; visibleArticles: number } | undefined;
  function sync() {
    const { summary, hide, matched, rows } = inspectNative(
      feed,
      assigned,
      total,
      presentation,
    );
    beforeFiltering ??= {
      feedVisible: summary.feedVisible,
      visibleArticles: summary.visibleArticles,
    };
    if (summary.reason) {
      hide.clear();
    }
    presentation.apply(hide);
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
  function reconcile() {
    try {
      sync();
    } catch {
      presentation.clear();
      hiddenCount = 0;
      last = "";
      onFailure();
    }
  }
  let frame = 0;
  function affectsPresentation(record: MutationRecord) {
    if (!relevantRowMutation(record)) return false;
    const key = record.attributeName;
    if (!key || !(record.target instanceof Element)) return true;
    if (record.oldValue === record.target.getAttribute(key)) return false;
    if (key === "style" || key === "class")
      return !record.target.parentElement?.closest("article");
    return true;
  }
  const observer = new MutationObserver((records) => {
    if (frame || !records.some(affectsPresentation)) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      reconcile();
    });
  });
  observer.observe(feed, {
    childList: true,
    subtree: true,
    attributeOldValue: true,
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
  reconcile();
  return {
    update(next: PostIdentity[], nextTotal: number) {
      if (
        total === nextTotal &&
        assigned.length === next.length &&
        assigned.every((row, index) => row.postId === next[index]?.postId)
      ) return;
      assigned = next;
      total = nextTotal;
      reconcile();
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      presentation.clear();
      return hiddenCount > 0;
    },
  };
}
