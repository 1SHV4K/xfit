import { memo, useState, useLayoutEffect, useRef } from "react";
import type { categoryEmbeds } from "../../rendering/category-embeds";
import { BookmarkPreview } from "./BookmarkPreview";
import type { CategoryBookmark } from "../../types/bookmark";
import { PostCategoryControl } from "../categories/PostCategoryControl";

export type MoveBookmark = (
  row: CategoryBookmark,
  anchor: HTMLButtonElement,
) => void;
export const BookmarkLinkCard = memo(function BookmarkLinkCard({
  height,
  row,
  register,
  move,
  remove,
  locate,
}: {
  height?: number;
  row: CategoryBookmark;
  register: ReturnType<typeof categoryEmbeds> | undefined;
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [attempt, retry] = useState(0);
  const [state, setState] = useState("local");
  useLayoutEffect(() => {
    setState("local");
    if (!register || row.localOnly || !container.current) return;
    setState("loading");
    return register(container.current, row.postId, setState);
  }, [register, row.localOnly, row.postId, attempt]);
  return (
    <li data-post={row.postId} style={{minHeight:height}}>
      <div ref={container} data-preview={state} aria-busy={state === "loading"} />
      {row.localOnly && <small>Protected post · local reference only.</small>}
      {state === "unavailable" && <div role="status" className="preview-error">
        <small>Preview unavailable</small>
        <button onClick={() => retry(n => n + 1)}>Retry preview</button>
      </div>}
      <div className="post-actions">
      <BookmarkPreview row={row} published={!!register && !row.localOnly && state !== "unavailable"} />
      <PostCategoryControl
        categoryId={row.categoryId}
        open={(anchor) => move(row, anchor)}
      />
      <button aria-label="Locate in loaded bookmarks" onClick={() => locate(row.postId)}>
        Locate
      </button>
      <button aria-label="Remove from local library" title="Remove from local library" onClick={() => remove(row.postId)}>
        Remove locally
      </button>
      </div>
    </li>
  );
});
