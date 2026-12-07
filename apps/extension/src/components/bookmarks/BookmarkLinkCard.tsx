import { useLayoutEffect, useRef } from "react";
import type { EmbedResult } from "../../rendering/embedded-post-renderer";
import { BookmarkPreview } from "./BookmarkPreview";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { useCategories } from "../LibraryCategories";

export type MoveBookmark = (id: string, category: string | null) => void;
export function BookmarkLinkCard({
  row,
  result,
  move,
  remove,
}: {
  row: ExperimentalBookmark;
  result?: EmbedResult | "loading" | "error";
  move: MoveBookmark;
  remove: (id: string) => void;
}) {
  const { categories } = useCategories();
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
      <label>
        Move to category{" "}
        <select
          value={row.categoryId ?? ""}
          onChange={(e) => move(row.postId, e.target.value || null)}
        >
          <option value="">Uncategorized</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => remove(row.postId)}>
        Remove from local library
      </button>
    </li>
  );
}
