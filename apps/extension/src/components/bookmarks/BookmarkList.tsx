import type { FeedState } from "../../storage/category-return";
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import type { CategoryBookmark } from "../../types/bookmark";
import { BookmarkLinkCard, type MoveBookmark } from "./BookmarkLinkCard";
import {

  INITIAL_POST_COUNT,
  POST_BATCH_SIZE,
  PREFETCH_REMAINING_POSTS,
} from "../../rendering/category-render-queue";
import { categoryEmbeds } from "../../rendering/category-embeds";
import { scrollContainer } from "../../integration/x/navigation-layout";

function feedRoot(list: HTMLElement) {
  const root = list.getRootNode();
  return scrollContainer(root instanceof ShadowRoot && root.host instanceof HTMLElement ? root.host : list);
}

export function BookmarkList({
  restore,
  rich,
  rows,
  hasMore,
  loadingMore,
  onNeedMore,
  move,
  remove,
  locate,
}: {
  restore?: FeedState;
  rich: boolean;
  rows: CategoryBookmark[];
  hasMore: boolean;
  loadingMore: boolean;
  onNeedMore: () => void;
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const [limit, setLimit] = useState(restore?.ids.length ?? INITIAL_POST_COUNT);
  const [dark, setDark] = useState<boolean>();
  const register = useMemo(() => rich && dark !== undefined ? categoryEmbeds(dark) : undefined, [rich, dark]);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = listRef.current;
    if (!list || !rich) return;
    const sync = () => {
      const [r = 0, g = 0, b = 0] = getComputedStyle(list).color.match(/\d+/g)?.map(Number) ?? [];
      setDark(r * .299 + g * .587 + b * .114 > 135);
    };
    const observer = new MutationObserver(sync);
    const host = (list.getRootNode() as ShadowRoot).host;
    for (let n: Element | null = host; n; n = n.parentElement)
      observer.observe(n, {attributeFilter: ["class", "style", "data-theme", "data-appearance"]});
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", sync);
    sync();
    return () => {
      scheme.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, [rich]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !restore) return;
    const anchor = list.children[rowsRef.current.findIndex(r => r.postId === restore.postId)];
    if (!anchor) return;
    const root = feedRoot(list) ?? window;
    const action = anchor.querySelector(".original-post") ?? anchor;
    let stopped = false;
    const align = () => {
      if (stopped || !action.isConnected) return;
      const delta = action.getBoundingClientRect().top - restore.offset;
      if (Math.abs(delta) > 1) root.scrollBy({top: delta, behavior:"instant"});
    };
    const observer = new ResizeObserver(align);
    observer.observe(list);
    for (const child of list.children) {
      observer.observe(child);
      if (child === anchor) break;
    }
    // X may issue a late scroll without changing the list dimensions.
    let correction = 0;
    const correct = () => {
      cancelAnimationFrame(correction);
      correction = requestAnimationFrame(align);
    };
    root.addEventListener("scroll", correct, {passive:true});
    const events = ["wheel","touchstart","pointerdown","keydown"];
    function stop() {
      stopped = true;
      root.removeEventListener("scroll", correct);
      cancelAnimationFrame(correction);
      observer.disconnect();
      events.forEach(name => window.removeEventListener(name, stop, true));
    }
    events.forEach(name => window.addEventListener(name, stop, true));
    align();
    correct();
    const timeout = window.setTimeout(stop, 10000);
    return () => { clearTimeout(timeout); stop(); };
  }, [restore]);
  const sentinelRef = useRef<HTMLButtonElement>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [scrolled, setScrolled] = useState(false);

  const displayedCount = Math.min(limit, rows.length);
  const canShowMore = displayedCount < rows.length || hasMore;
  const triggerIndex = Math.max(
    0,
    displayedCount - PREFETCH_REMAINING_POSTS,
  );

  useEffect(() => {
    if (!canShowMore || scrolled) return;
    const listEl = listRef.current;
    const rootEl = listEl ? feedRoot(listEl) : null;
    const target = rootEl ?? window;
    const onScroll = () => setScrolled(true);
    const events = restore ? ["wheel","touchmove","keydown","pointerdown"] : ["scroll"];
    events.forEach(event => target.addEventListener(event, onScroll, { passive: true, once: true }));
    return () => events.forEach(event => target.removeEventListener(event, onScroll));
  }, [canShowMore, scrolled, restore]);

  useEffect(() => {
    if (!canShowMore || !scrolled) return;
    const listEl = listRef.current;
    const rootEl = listEl ? feedRoot(listEl) : null;
    const triggerBatch = () => {
      if (displayedCount < rowsRef.current.length) {
        setLimit((n) => n + POST_BATCH_SIZE);
      } else if (hasMore && !loadingMore) {
        setLimit((n) => Math.max(n, rowsRef.current.length + POST_BATCH_SIZE));
        onNeedMore();
      }
    };
    const prefetchEl = listEl?.children[triggerIndex] as HTMLElement | undefined;
    const sentinelEl = sentinelRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          triggerBatch();
        }
      },
      {
        root: rootEl,
        rootMargin: "200px 0px",
      },
    );
    if (prefetchEl) observer.observe(prefetchEl);
    if (sentinelEl) observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [
    canShowMore,
    scrolled,
    displayedCount,
    triggerIndex,
    hasMore,
    loadingMore,
    onNeedMore,
  ]);

  const visibleRows = rows.slice(0, limit);
  return (
    <>
      <ul className="category-posts" ref={listRef}>
        {visibleRows.map((row) => (
          <BookmarkLinkCard
            height={restore?.heights[row.postId]}
            key={row.postId}
            row={row}
            move={move}
            remove={remove}
            locate={locate}
            register={register}
          />
        ))}
      </ul>
      {canShowMore && (
        <button
          ref={sentinelRef}
          disabled={loadingMore}
          onClick={() => {
            if (displayedCount < rows.length) {
              setLimit((n) => n + POST_BATCH_SIZE);
            } else if (hasMore && !loadingMore) {
              setLimit((n) => Math.max(n, rows.length + POST_BATCH_SIZE));
              onNeedMore();
            }
          }}
        >
          {loadingMore ? "Loading more posts…" : "Show more posts"}
        </button>
      )}
    </>
  );
}
