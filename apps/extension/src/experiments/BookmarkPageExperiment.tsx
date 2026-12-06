import { historyEntryKey } from "../storage/category-return";
import { useBookmarkRenderer } from "../rendering/use-bookmark-renderer";
import { useCallback, useEffect, useRef, useMemo, useState } from "react";
import { browser } from "wxt/browser";
import { CategoryBar } from "../components/categories/CategoryBar";
import { CategoryFeed } from "../components/bookmarks/CategoryFeed";
import { CategoryPicker } from "../components/popup/CategoryPicker";
import { observeFixtureSave } from "../integration/x/bookmark-button-adapter";
import {
  getBookmarksByCategory,
  libraryKey,
} from "../storage/experimental.repository";
import { request } from "../storage/messages";
import type { ExperimentalBookmark } from "../types/bookmark";
import { normalizePostUrl } from "../utils/post-url";

export function BookmarkPageExperiment({
  feed,
  initialCategory,
  remember,
}: {
  feed: HTMLElement | null;
  initialCategory: string | null;
  remember: (id: string | null) => void;
}) {
  const [rows, setRows] = useState<ExperimentalBookmark[]>([]);
  const [selected, select] = useState<string | null>(initialCategory);
  const interacted = useRef(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [picker, setPicker] = useState<{
    anchor: HTMLElement;
    url: string;
    title?: string;
  } | null>(null);
  const [error, setError] = useState("");
  const close = useCallback(() => setPicker(null), []);
  useEffect(() => {
    let live = true;
    const entry = historyEntryKey();
    if (entry)
      browser.runtime
        .sendMessage({ type: "READ_RETURN", entry })
        .then((value) => {
          if (live && !interacted.current && value && "category" in value) {
            remember(value.category);
            select(value.category);
          }
        })
        .catch(() =>
          console.debug("[X Bookmark Manager] Return category unavailable"),
        );
    const changed = (
      changes: Record<string, { newValue?: unknown }>,
      area: string,
    ) => {
      if (area === "local" && changes[libraryKey]) {
        setRows(
          (changes[libraryKey]?.newValue ?? []) as ExperimentalBookmark[],
        );
      }
    };
    browser.storage.onChanged.addListener(changed);
    request({ type: "LIST" })
      .then((result) => {
        if (live) setRows(result);
      })
      .catch((e) => {
        if (live) setError(String(e));
      });
    let stop: (() => void) | undefined;
    if (import.meta.env.MODE === "fixture")
      stop = observeFixtureSave((anchor, url) => setPicker({ anchor, url }));
    return () => {
      live = false;
      stop?.();
      browser.storage.onChanged.removeListener(changed);
    };
  }, []);
  const matches = useMemo(
    () => getBookmarksByCategory(rows, selected),
    [rows, selected],
  );
  const renderer = useBookmarkRenderer(feed, selected, matches);
  return (
    <section aria-label="Local bookmarks">
      <strong>Local bookmarks</strong>
      <p>
        Counts include only links saved here. Use X’s Copy link on a bookmark,
        then choose Categorize.
      </p>
      <CategoryBar
        rows={rows}
        selected={selected}
        select={(id) => {
          interacted.current = true;
          remember(id);
          select(id);
        }}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            normalizePostUrl(url);
            setPicker({
              anchor: e.currentTarget.querySelector("button")!,
              url: url.trim(),
              title,
            });
            setError("");
          } catch (e) {
            setError(String(e));
          }
        }}
      >
        <input
          aria-label="Post link"
          placeholder="Paste an X post link"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <input
          aria-label="Optional title"
          placeholder="Title (optional)"
          maxLength={160}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button>Categorize</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {picker && (
        <CategoryPicker
          anchor={picker.anchor}
          close={close}
          choose={async (categoryId) => {
            try {
              await request({
                type: "SAVE",
                url: picker.url,
                title: picker.title,
                categoryId,
              });
              setError("");
              close();
              setUrl("");
              setTitle("");
              picker.anchor.focus();
            } catch (e) {
              setError(String(e));
            }
          }}
        />
      )}
      {selected !== "all" && (
        <>
          {!feed && (
            <p>
              Local links appear alongside the native page. X’s feed below is
              unfiltered.
            </p>
          )}
          {renderer.native && (
            <p>
              {renderer.rendered.length} of {matches.length} local references in
              the loaded fixture feed. Other saved references appear as links.
            </p>
          )}
          {renderer.links.length > 0 && (
            <p>Saved links · inline preview unavailable</p>
          )}
          {(renderer.links.length > 0 || matches.length === 0) && (
            <CategoryFeed
              rows={renderer.links}
              move={(postId, categoryId) => {
                request({ type: "MOVE", postId, categoryId })
                  .then(() => setError(""))
                  .catch((e) => setError(String(e)));
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
