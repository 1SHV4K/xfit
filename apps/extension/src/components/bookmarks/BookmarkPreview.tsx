import type { ExperimentalBookmark } from "../../types/bookmark";
import { categoryName } from "../../types/category";
export function BookmarkPreview({ row }: { row: ExperimentalBookmark }) {
  return (
    <>
      <strong>{row.title ?? categoryName(row.categoryId)}</strong>
      {row.title && <span> · {categoryName(row.categoryId)}</span>}
      <p>{row.url}</p>
      <a href={row.url} target="_blank" rel="noopener noreferrer">
        Open on X
      </a>
    </>
  );
}
