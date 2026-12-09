import { memo, useLayoutEffect, useRef } from "react";
import type { EmbedResult } from "../../rendering/embedded-post-renderer";
import { BookmarkPreview } from "./BookmarkPreview";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { PostCategoryControl } from "../categories/PostCategoryControl";

export type MoveBookmark = (
  row: ExperimentalBookmark,
  anchor: HTMLButtonElement,
) => void;
export const BookmarkLinkCard = memo(function BookmarkLinkCard({
  row,
  result,
  move,
  remove,
  locate,
}: {
  row: ExperimentalBookmark;
  result?: EmbedResult | "loading" | "error";
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (result && typeof result === "object" && result.status === "rendered")
      container.current?.replaceChildren(result.markup.cloneNode(true));
    else container.current?.replaceChildren();
  }, [result]);
  const state =
    typeof result === "object"
      ? result.status === "rendered"
        ? "rendered"
        : result.reason
      : (result ?? "pending");
  const labels = {
    pending: "Preview queued",
    loading: "Loading public post…",
    error: "Preview could not load.",
    unsupported: "Unsupported preview.",
    "local-only": "Protected post · local reference only.",
    inaccessible: "X Publish denied access to this preview.",
    unavailable: "X Publish has no preview for this post.",
    rendered: "",
  };
  return (
    <li>
      <div ref={container} data-preview={state} />
      {labels[state] && <p>{labels[state]}</p>}
      <BookmarkPreview row={row} published={state === "rendered"} />
      <PostCategoryControl
        categoryId={row.categoryId}
        open={(anchor) => move(row, anchor)}
      />
      <button onClick={() => locate(row.postId)}>
        Locate in loaded bookmarks
      </button>
      <button onClick={() => remove(row.postId)}>
        Remove from local library
      </button>
    </li>
  );
});
