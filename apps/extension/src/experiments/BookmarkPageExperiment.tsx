import { diagnostic } from "../integration/x/diagnostics";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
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
    const changed = (
      changes: Record<string, { newValue?: unknown }>,
      area: string,
    ) => {
      if (area === "local" && changes[libraryKey]) {
        setRows((changes[libraryKey].newValue ?? []) as ExperimentalBookmark[]);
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
  useLayoutEffect(() => {
    if (!feed || selected === "all") return;
    const previous = feed.style.getPropertyValue("display");
    const priority = feed.style.getPropertyPriority("display");
    const originalPage = location.pathname;
    const scrollY = window.scrollY;
    feed.style.setProperty("display", "none", "important");
    return () => {
      if (
        feed.style.getPropertyValue("display") !== "none" ||
        feed.style.getPropertyPriority("display") !== "important"
      )
        return;
      feed.style.setProperty("display", previous, priority);
      diagnostic("Native feed restored");
      if (
        feed.isConnected &&
        location.pathname === originalPage &&
        feed.getClientRects().length
      )
        window.scrollTo({ top: scrollY, behavior: "instant" });
    };
  }, [feed, selected === "all"]);
  return (
    <section aria-label="Local test library">
      <strong>Local test library</strong>
      <CategoryBar
        rows={rows}
        selected={selected}
        select={(id) => {
          remember(id);
          select(id);
        }}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            const normalized = normalizePostUrl(url);
            setPicker({
              anchor: e.currentTarget.querySelector("button")!,
              url: normalized,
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
          {!feed && <p>Local links appear alongside the native page.</p>}
          <CategoryFeed
            rows={getBookmarksByCategory(rows, selected)}
            move={(postId, categoryId) => {
              request({ type: "MOVE", postId, categoryId })
                .then(() => setError(""))
                .catch((e) => setError(String(e)));
            }}
          />
        </>
      )}
    </section>
  );
}
