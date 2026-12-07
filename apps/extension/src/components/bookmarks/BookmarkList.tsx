import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { BookmarkLinkCard, type MoveBookmark } from "./BookmarkLinkCard";
import {
  orderedBookmarks,
  categoryQueue,
} from "../../rendering/category-render-queue";
import {
  loadPublishedPost,
  type EmbedResult,
} from "../../rendering/embedded-post-renderer";

export function BookmarkList({
  rows,
  move,
  remove,
}: {
  rows: ExperimentalBookmark[];
  move: MoveBookmark;
  remove: (id: string) => void;
}) {
  const ordered = useMemo(() => orderedBookmarks(rows), [rows]);
  const [limit, setLimit] = useState(4);
  const [results, setResults] = useState(
    new Map<string, EmbedResult | "loading" | "error">(),
  );
  const queue = useRef<ReturnType<typeof categoryQueue<EmbedResult>> | null>(
    null,
  );
  const sentinel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    setResults(new Map());
    const q = categoryQueue(ordered, loadPublishedPost, (id, value) =>
      setResults((old) => new Map(old).set(id, value)),
    );
    queue.current = q;
    q.reveal(4);
    return () => {
      q.dispose();
      queue.current = null;
    };
  }, [ordered]);
  useEffect(() => {
    queue.current?.reveal(limit);
  }, [limit, ordered]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting))
        setLimit((n) => Math.min(n + 4, ordered.length));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ordered.length, limit]);
  return (
    <>
      <ul>
        {ordered.slice(0, limit).map((row) => (
          <BookmarkLinkCard
            key={row.postId}
            row={row}
            move={move}
            remove={remove}
            result={results.get(row.postId)}
          />
        ))}
      </ul>
      {limit < ordered.length && (
        <button ref={sentinel} onClick={() => setLimit((n) => n + 4)}>
          Show more posts
        </button>
      )}
    </>
  );
}
