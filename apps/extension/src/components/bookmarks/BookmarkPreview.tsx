import { normalizePostUrl } from "../../utils/post-url";
import { accountHint } from "../../integration/x/account-context";
import { browser } from "wxt/browser";
import { historyEntryKey } from "../../storage/category-return";
import type { CategoryBookmark } from "../../types/bookmark";
import { useCategories } from "../LibraryCategories";
export function BookmarkPreview({
  row,
  published = false,
}: {
  row: CategoryBookmark;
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
        className="original-post"
        href={row.normalizedUrl}
        title="Read the full post, like, reply, repost or visit the profile on X"
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          event.stopPropagation();
          const entry = historyEntryKey();
          if (entry)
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
          window.location.assign(normalizePostUrl(row.normalizedUrl));
        }}
        target="_self"
        rel="noreferrer"
      >
        Open on X <span aria-hidden="true">→</span>
      </a>
    </>
  );
}
