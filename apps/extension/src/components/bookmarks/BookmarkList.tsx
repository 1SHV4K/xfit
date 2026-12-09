import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { BookmarkLinkCard, type MoveBookmark } from "./BookmarkLinkCard";
import {
  categoryQueue,
  INITIAL_POST_COUNT,
  POST_BATCH_SIZE,
  PREFETCH_REMAINING_POSTS,
} from "../../rendering/category-render-queue";
import {
  loadPublishedPost,
  type EmbedResult,
} from "../../rendering/embedded-post-renderer";
import { scrollContainer } from "../../integration/x/navigation-layout";

export function BookmarkList({
  scopeKey,
  rows,
  hasMore,
  loadingMore,
  onNeedMore,
  move,
  remove,
  locate,
}: {
  scopeKey: string;
  rows: ExperimentalBookmark[];
  hasMore: boolean;
  loadingMore: boolean;
  onNeedMore: () => void;
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const [limit, setLimit] = useState(INITIAL_POST_COUNT);
  const [results, setResults] = useState(
    () => new Map<string, EmbedResult | "loading" | "error">(),
  );
  const queue = useRef<ReturnType<typeof categoryQueue<EmbedResult>> | null>(
    null,
  );
  const cache = useRef(new Map<string, EmbedResult>());
  const listRef = useRef<HTMLUListElement>(null);
  const sentinelRef = useRef<HTMLButtonElement>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [scrolled, setScrolled] = useState(false);

  useLayoutEffect(() => {
    setLimit(INITIAL_POST_COUNT);
    setResults(new Map());
    setScrolled(false);
    const q = categoryQueue(
      rowsRef.current,
      async (row, signal) => {
        const key = JSON.stringify([
          row.postId,
          row.normalizedUrl,
          row.localOnly,
        ]);
        const cached = cache.current.get(key);
        if (cached) return cached;
        const result = await loadPublishedPost(row, signal);
        if (!signal.aborted) cache.current.set(key, result);
        return result;
      },
      (id, value) =>
        setResults((old) => {
          if (old.get(id) === value) return old;
          const next = new Map(old);
          next.set(id, value);
          return next;
        }),
    );
    queue.current = q;
    q.reveal(INITIAL_POST_COUNT);
    return () => {
      q.dispose();
      queue.current = null;
    };
  }, [scopeKey]);

  useEffect(() => {
    queue.current?.append(rows);
    queue.current?.reveal(limit);
  }, [rows, limit]);

  const displayedCount = Math.min(limit, rows.length);
  const canShowMore = displayedCount < rows.length || hasMore;
  const triggerIndex = Math.max(
    0,
    displayedCount - PREFETCH_REMAINING_POSTS,
  );

  useEffect(() => {
    if (!canShowMore || scrolled) return;
    const listEl = listRef.current;
    const rootEl = listEl ? scrollContainer(listEl) : null;
    const target = rootEl ?? window;
    const onScroll = () => setScrolled(true);
    target.addEventListener("scroll", onScroll, { passive: true, once: true });
    return () => target.removeEventListener("scroll", onScroll);
  }, [canShowMore, scrolled]);

  useEffect(() => {
    if (!canShowMore || !scrolled) return;
    const listEl = listRef.current;
    const rootEl = listEl ? scrollContainer(listEl) : null;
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
      <ul ref={listRef}>
        {visibleRows.map((row) => (
          <BookmarkLinkCard
            key={row.postId}
            row={row}
            move={move}
            remove={remove}
            locate={locate}
            result={results.get(row.postId)}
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
