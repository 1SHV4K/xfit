import type { ExperimentalBookmark } from "../../types/bookmark";
import { BookmarkLinkCard, type MoveBookmark } from "./BookmarkLinkCard";

export function BookmarkList({
  rows,
  move,
}: {
  rows: ExperimentalBookmark[];
  move: MoveBookmark;
}) {
  return (
    <ul>
      {rows.map((row) => (
        <BookmarkLinkCard key={row.postId} row={row} move={move} />
      ))}
    </ul>
  );
}
