import { EmptyState } from "./EmptyState";
import { BookmarkList } from "./BookmarkList";
import type { ExperimentalBookmark } from "../../types/bookmark";
import type { MoveBookmark } from "./BookmarkLinkCard";

export function CategoryFeed({
  rows,
  move,
}: {
  rows: ExperimentalBookmark[];
  move: MoveBookmark;
}) {
  return rows.length ? (
    <BookmarkList rows={rows} move={move} />
  ) : (
    <EmptyState />
  );
}
