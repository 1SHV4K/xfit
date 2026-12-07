import { EmptyState } from "./EmptyState";
import { BookmarkList } from "./BookmarkList";
import type { ExperimentalBookmark } from "../../types/bookmark";
import type { MoveBookmark } from "./BookmarkLinkCard";

export function CategoryFeed({
  rows,
  move,
  remove,
}: {
  rows: ExperimentalBookmark[];
  move: MoveBookmark;
  remove: (id: string) => void;
}) {
  return rows.length ? (
    <BookmarkList rows={rows} move={move} remove={remove} />
  ) : (
    <EmptyState />
  );
}
