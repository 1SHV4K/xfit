import { CategoryTab } from "./CategoryTab";
import { categories, categoryName } from "../../types/category";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { getBookmarksByCategory } from "../../storage/experimental.repository";

export function CategoryBar({
  rows,
  selected,
  select,
}: {
  rows: ExperimentalBookmark[];
  selected: string | null;
  select: (id: string | null) => void;
}) {
  return (
    <div className="bar" role="group" aria-label="Bookmark categories">
      <CategoryTab active={selected === "all"} select={() => select("all")}>
        All Bookmarks
      </CategoryTab>
      {[null, ...categories.map((c) => c.id)].map((id) => (
        <CategoryTab
          key={id ?? "none"}
          active={selected === id}
          select={() => select(id)}
        >
          {categoryName(id)} ({getBookmarksByCategory(rows, id).length})
        </CategoryTab>
      ))}
      <button disabled title="Mock categories in Phase 0">
        Create Category
      </button>
    </div>
  );
}
