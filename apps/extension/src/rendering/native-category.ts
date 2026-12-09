import type { PostIdentity } from "./native-row-discovery";
import { findBookmarksPageContainer } from "../integration/x/page-adapter";
import { detectPageContext } from "../integration/x/history-adapter";
import { discoverRows, relevantRowMutation, rowBoundary } from "./native-row-discovery";
import {
  bumpDiagCounter,
  diagIsolationMode,
  isDiagEnabled,
  recordDiag,
  snapshotFeedGeometry,
} from "./phase5-diagnostics";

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
  const cells = rows.map((r) => virtualCell(r.article, feed, presentation));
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
  const keepCells: { cell: HTMLElement; y: number }[] = [];
  const matchingEntries: { article: HTMLElement; y: number }[] = [];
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
      if (virtual && cell) keepCells.push({ cell: cell.cell, y: cell.y });
      matchingEntries.push({ article: row.article, y: cell?.y ?? 0 });
    } else if (boundary.node) hide.add(boundary.node);
  }
  if (virtual) {
    keepCells.sort((a, b) => a.y - b.y);
    matchingEntries.sort((a, b) => a.y - b.y);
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
    visibleArticles: rows.filter((r) =>
      r.article.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    ).length,
    ownedHiddenNodes: 0,
    feedConnected: !!feed?.isConnected,
    feedVisible:
      feed?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ??
      false,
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
    presentedRows: 0,
    viewportMatches: 0,
    leadingGapPx: 0,
    overlappingRows: 0,
    coveredRows: 0,
    missingReferences: Math.max(0, total - matched.size),
    videos: rows.reduce((n, r) => n + r.videos, 0),
    matchingVideos,
  };
  return {
    summary,
    hide,
    matched,
    rows,
    list: virtual ? list : null,
    keepCells: keepCells.map((c) => c.cell),
    matchingArticles: matchingEntries.map((m) => m.article),
    virtual,
  };
}
export type NativeSummary = ReturnType<typeof inspectNative>["summary"];

function isClippedByAncestor(article: HTMLElement, rect: DOMRect) {
  for (
    let el = article.parentElement;
    el && el !== document.documentElement;
    el = el.parentElement
  ) {
    const style = getComputedStyle(el);
    const clipX = style.overflowX === "hidden" || style.overflowX === "clip";
    const clipY = style.overflowY === "hidden" || style.overflowY === "clip";
    if (!clipX && !clipY) continue;
    const er = el.getBoundingClientRect();
    if (er.width <= 0 || er.height <= 0) return true;
    if (clipX && (rect.right <= er.left + 1 || rect.left >= er.right - 1))
      return true;
    if (clipY && (rect.bottom <= er.top + 1 || rect.top >= er.bottom - 1))
      return true;
  }
  return false;
}

function verifyPresentation(
  feed: HTMLElement,
  container: HTMLElement,
  matchingArticles: HTMLElement[],
) {
  if (!matchingArticles.length) {
    return {
      presentedRows: 0,
      viewportMatches: 0,
      leadingGapPx: 0,
      overlappingRows: 0,
      coveredRows: 0,
      failureReason: null as string | null,
    };
  }
  let presentedRows = 0;
  let viewportMatches = 0;
  let coveredRows = 0;
  const presentedRects: DOMRect[] = [];
  for (const article of matchingArticles) {
    const visible =
      article.isConnected &&
      article.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const rect = article.getBoundingClientRect();
    const nonZero = rect.width > 0 && rect.height > 0;
    const clipped = nonZero ? isClippedByAncestor(article, rect) : true;
    if (!visible || !nonZero || clipped) continue;
    presentedRows++;
    presentedRects.push(rect);
    const inViewport =
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (inViewport) {
      viewportMatches++;
      const visTop = Math.max(rect.top, 0);
      const visBot = Math.min(rect.bottom, window.innerHeight);
      const visLeft = Math.max(rect.left, 0);
      const visRight = Math.min(rect.right, window.innerWidth);
      if (visBot - visTop > 4 && visRight - visLeft > 4) {
        const cx = Math.min(
          Math.max(visLeft + (visRight - visLeft) / 2, 1),
          window.innerWidth - 1,
        );
        const cy = Math.min(
          Math.max(visTop + Math.min(24, (visBot - visTop) / 2), 1),
          window.innerHeight - 1,
        );
        const hit = document.elementFromPoint(cx, cy);
        if (
          hit &&
          feed.contains(hit) &&
          !article.contains(hit) &&
          !hit.contains(article)
        ) {
          coveredRows++;
        }
      }
    }
  }
  let overlappingRows = 0;
  for (let i = 0; i < presentedRects.length - 1; i++) {
    if (presentedRects[i + 1]!.top < presentedRects[i]!.bottom - 1) {
      overlappingRows++;
    }
  }
  const containerTop = container.getBoundingClientRect().top;
  const leadingGapPx = presentedRects[0]
    ? Math.max(0, Math.round(presentedRects[0].top - containerTop))
    : 0;
  let failureReason: string | null = null;
  if (presentedRows < matchingArticles.length) {
    failureReason = "matching post hidden or clipped after presentation";
  } else if (overlappingRows > 0) {
    failureReason = "matching posts overlapped after presentation";
  } else if (coveredRows > 0) {
    failureReason = "matching post covered by another feed element";
  } else if (leadingGapPx > 120) {
    failureReason = "excessive empty space preceded first matching post";
  }
  return {
    presentedRows,
    viewportMatches,
    leadingGapPx,
    overlappingRows,
    coveredRows,
    failureReason,
  };
}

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
    bumpDiagCounter("syncs");
    const mode = diagIsolationMode();
    const {
      summary,
      hide,
      matched,
      rows,
      list,
      keepCells,
      matchingArticles,
      virtual,
    } = inspectNative(feed, assigned, total, presentation);
    beforeFiltering ??= {
      feedVisible: summary.feedVisible,
      visibleArticles: summary.visibleArticles,
    };
    const matchSet = isDiagEnabled() ? new Set(matchingArticles) : undefined;
    if (summary.reason || mode === "A" || mode === "B" || mode === "F") {
      presentation.clear();
      hiddenCount = 0;
      if (!summary.reason && (mode === "B" || mode === "F")) {
        const geometry = verifyPresentation(
          feed,
          list ?? feed,
          matchingArticles,
        );
        summary.presentedRows = geometry.presentedRows;
        summary.viewportMatches = geometry.viewportMatches;
        summary.leadingGapPx = geometry.leadingGapPx;
        summary.overlappingRows = geometry.overlappingRows;
        summary.coveredRows = geometry.coveredRows;
      }
    } else {
      const compact = mode !== "C";
      presentation.apply({ list, keepCells, hide, virtual, compact });
      hiddenCount = hide.size;
      const geometry = verifyPresentation(
        feed,
        list ?? feed,
        matchingArticles,
      );
      summary.presentedRows = geometry.presentedRows;
      summary.viewportMatches = geometry.viewportMatches;
      summary.leadingGapPx = geometry.leadingGapPx;
      summary.overlappingRows = geometry.overlappingRows;
      summary.coveredRows = geometry.coveredRows;
      if (geometry.failureReason) {
        recordDiag("native:geometry-fail", {
          isolationMode: mode,
          failureReason: geometry.failureReason,
          geometry,
          snap: snapshotFeedGeometry(feed, matchSet),
        });
        if (mode === "E") {
          presentation.clear();
          hiddenCount = 0;
          summary.reason = geometry.failureReason;
        }
      }
    }
    summary.ownedHiddenNodes = hiddenCount;
    summary.visibleArticles = rows.filter((r) =>
      r.article.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    ).length;
    summary.feedVisible = feed.checkVisibility({
      visibilityProperty: true,
      opacityProperty: true,
    });
    const signature = JSON.stringify([summary, ...matched]);
    if (last !== signature) {
      last = signature;
      if (isDiagEnabled()) {
        recordDiag("native:sync", {
          isolationMode: mode,
          reason: summary.reason,
          virtualLayout: summary.virtualLayout,
          candidateArticles: summary.candidateArticles,
          acceptedRows: summary.acceptedRows,
          rejectedRows: summary.rejectedRows,
          rejectionCounts: summary.rejectionCounts,
          identityReasons: summary.identityReasons,
          resolvedPrimaryIds: summary.resolvedPrimaryIds,
          unresolvedPrimaryIds: summary.unresolvedPrimaryIds,
          matchingRows: summary.matchingRows,
          presentedRows: summary.presentedRows,
          viewportMatches: summary.viewportMatches,
          leadingGapPx: summary.leadingGapPx,
          overlappingRows: summary.overlappingRows,
          coveredRows: summary.coveredRows,
          ownedHiddenNodes: summary.ownedHiddenNodes,
          visibleArticles: summary.visibleArticles,
          feedVisible: summary.feedVisible,
          snap: snapshotFeedGeometry(feed, matchSet),
        });
      }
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
