import { memo, useState, useLayoutEffect, useRef } from "react";
import type { categoryEmbeds } from "../../rendering/category-embeds";
import { BookmarkPreview } from "./BookmarkPreview";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { PostCategoryControl } from "../categories/PostCategoryControl";

export type MoveBookmark = (
  row: ExperimentalBookmark,
  anchor: HTMLButtonElement,
) => void;
export const BookmarkLinkCard = memo(function BookmarkLinkCard({
  row,
  register,
  move,
  remove,
  locate,
}: {
  row: ExperimentalBookmark;
  register: ReturnType<typeof categoryEmbeds> | undefined;
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState("local");
  useLayoutEffect(() => {
    setState("local");
    if (!register || row.localOnly || !container.current) return;
    return register(container.current, row.postId, (ready, failed) =>
      setState(ready ? "rendered" : failed ? "unavailable" : "local"));
  }, [register, row.localOnly, row.postId]);
  return (
    <li>
      <div ref={container} data-preview={state} />
      {row.localOnly && <small>Protected post · local reference only.</small>}
      {state === "unavailable" && <small>Preview unavailable</small>}
      <div className="post-actions">
      <BookmarkPreview row={row} published={state === "rendered"} />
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
