import { BookmarkPreview } from "./BookmarkPreview";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { categories } from "../../types/category";

export type MoveBookmark = (id: string, category: string | null) => void;
export function BookmarkLinkCard({
  row,
  move,
}: {
  row: ExperimentalBookmark;
  move: MoveBookmark;
}) {
  return (
    <li>
      <BookmarkPreview row={row} />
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
    </li>
  );
}
