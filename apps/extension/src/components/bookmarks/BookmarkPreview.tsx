import { accountHint } from "../../integration/x/account-context";
import { browser } from "wxt/browser";
import { historyEntryKey } from "../../storage/category-return";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { useCategories } from "../LibraryCategories";
export function BookmarkPreview({
  row,
  published = false,
}: {
  row: ExperimentalBookmark;
  published?: boolean;
}) {
  const { categoryName } = useCategories();
  return (
    <>
      {(row.title || !published) && (
        <strong>{row.title ?? categoryName(row.categoryId)}</strong>
      )}
      {row.title && <span> · {categoryName(row.categoryId)}</span>}
      {!published && <p>{row.normalizedUrl}</p>}
      <a
        href={row.normalizedUrl}
        title="Read the full post, like, reply, repost or visit the profile on X"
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
                account: accountHint(document),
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
