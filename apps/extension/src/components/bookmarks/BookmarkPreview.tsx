import { normalizePostUrl } from "../../utils/post-url";
import { accountHint } from "../../integration/x/account-context";
import { browser } from "wxt/browser";
import { useContext } from "react";
import { FeedSnapshot, historyEntryKey } from "../../storage/category-return";
import type { CategoryBookmark } from "../../types/bookmark";
import { useCategories } from "../LibraryCategories";
export function BookmarkPreview({
  row,
  published = false,
}: {
  row: CategoryBookmark;
  published?: boolean;
}) {
  const snapshot = useContext(FeedSnapshot);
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
        onClick={async (event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          event.stopPropagation();
          const entry = historyEntryKey();
          const cards = event.currentTarget.closest("ul")?.children ?? [];
          const heights = Object.fromEntries(Array.from(cards, card => [
            card.getAttribute("data-post"), card.getBoundingClientRect().height,
          ]));
          if (entry && snapshot)
            await browser.runtime
              .sendMessage({
                type: "REMEMBER_RETURN",
                entry,
                account: accountHint(document),
                category: snapshot.category,
                feed: {...snapshot, heights, postId: row.postId,
                  offset: event.currentTarget.getBoundingClientRect().top},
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
        Read full post <span aria-hidden="true">→</span>
      </a>
    </>
  );
}
