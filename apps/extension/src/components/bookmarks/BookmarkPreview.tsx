import { browser } from "wxt/browser";
import { historyEntryKey } from "../../storage/category-return";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { categoryName } from "../../types/category";
export function BookmarkPreview({ row }: { row: ExperimentalBookmark }) {
  return (
    <>
      <strong>{row.title ?? categoryName(row.categoryId)}</strong>
      {row.title && <span> · {categoryName(row.categoryId)}</span>}
      <p>{row.normalizedUrl}</p>
      <a
        href={row.normalizedUrl}
        onClick={(event) => {
          const entry = historyEntryKey();
          if (
            entry &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey &&
            !event.altKey
          )
            void browser.runtime
              .sendMessage({
                type: "REMEMBER_RETURN",
                entry,
                category: row.categoryId,
              })
              .catch(() =>
                console.debug(
                  "[X Bookmark Manager] Return category unavailable",
                ),
              );
        }}
        target="_self"
        rel="noreferrer"
      >
        Open on X
      </a>
    </>
  );
}
