import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { BookmarkLinkCard, type MoveBookmark } from "./BookmarkLinkCard";
import { categoryQueue } from "../../rendering/category-render-queue";
import {
  loadPublishedPost,
  type EmbedResult,
} from "../../rendering/embedded-post-renderer";

export function BookmarkList({
  rows,
  move,
  remove,
  locate,
}: {
  rows: ExperimentalBookmark[];
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const [limit, setLimit] = useState(4);
  const [results, setResults] = useState(
    new Map<string, EmbedResult | "loading" | "error">(),
  );
  const queue = useRef<ReturnType<typeof categoryQueue<EmbedResult>> | null>(
    null,
  );
  // A category refresh can change names or counts without changing any preview input.
  const previewKey = JSON.stringify(
    rows.map((row) => [row.postId, row.normalizedUrl, row.localOnly]),
  );
  const cache = useRef(new Map<string, EmbedResult>());
  const sentinel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    setResults(new Map());
    const valid = new Set(
      rows.map((row) =>
        JSON.stringify([row.postId, row.normalizedUrl, row.localOnly]),
      ),
    );
    for (const key of cache.current.keys())
      if (!valid.has(key)) cache.current.delete(key);
    const q = categoryQueue(
      rows,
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
      (id, value) => setResults((old) => new Map(old).set(id, value)),
    );
    queue.current = q;
    q.reveal(4);
    return () => {
      q.dispose();
      queue.current = null;
    };
  }, [previewKey]);
  useEffect(() => {
    queue.current?.reveal(limit);
  }, [limit, rows]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting))
        setLimit((n) => Math.min(n + 4, rows.length));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [rows.length, limit]);
  return (
    <>
      <ul>
        {rows.slice(0, limit).map((row) => (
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
      {limit < rows.length && (
        <button ref={sentinel} onClick={() => setLimit((n) => n + 4)}>
          Show more posts
        </button>
      )}
    </>
  );
}
