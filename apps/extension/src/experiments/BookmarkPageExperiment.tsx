import { NativeRendererDiagnostics } from "../components/bookmarks/NativeRendererDiagnostics";
import { NativeCategorizeButton } from "../components/bookmarks/NativeCategorizeButton";
import { primaryPermalink } from "../rendering/native-post-identity";
import { categoryName } from "../types/category";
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
  rowsOnly,
  initialCategory,
  remember,
}: {
  feed: HTMLElement | null;
  rowsOnly: boolean;
  initialCategory: string | null;
  remember: (id: string | null) => void;
}) {
  const [rows, setRows] = useState<ExperimentalBookmark[]>([]);
  const [selected, select] = useState<string | null>(initialCategory);
  const [libraryReady, setLibraryReady] = useState(false);
  const [experimental, setExperimental] = useState(false);
  const [diagnosticsUnlocked, setDiagnosticsUnlocked] = useState(false);
  const [preview, setPreview] = useState(false);
  const [picking, setPicking] = useState(false);
  const interacted = useRef(false);
  const [manual, setManual] = useState(false);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [picker, setPicker] = useState<{
    anchor: HTMLElement;
    url: string;
    title?: string;
    timestamp?: HTMLAnchorElement;
  } | null>(null);
  const [error, setError] = useState("");
  const close = useCallback(() => setPicker(null), []);
  useEffect(() => {
    let live = true;
    browser.storage.local.get("phase0.nativeValidation").then((value) => {
      if (live && location.pathname === "/i/history")
        setExperimental(value["phase0.nativeValidation"] === true);
    });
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
        setLibraryReady(true);
        setRows(
          (changes[libraryKey]?.newValue ?? []) as ExperimentalBookmark[],
        );
      }
    };
    browser.storage.onChanged.addListener(changed);
    request({ type: "LIST" })
      .then((result) => {
        if (live) {
          setRows(result);
          setLibraryReady(true);
        }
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
  const renderer = useBookmarkRenderer(
    feed,
    rowsOnly,
    libraryReady ? selected : "all",
    matches,
    experimental && !preview,
  );
  useEffect(() => {
    if (!picking || !feed || selected !== "all") return;
    const choose = (event: MouseEvent) => {
      const anchor =
        event.target instanceof Element ? event.target.closest("a") : null;
      const article = anchor?.closest<HTMLElement>("article");
      if (!article || !anchor?.querySelector("time")) return;
      event.preventDefault();
      event.stopPropagation();
      setPicking(false);
      const ref = primaryPermalink(article);
      if (ref && ref.link === anchor) {
        setPicker({ anchor, url: ref.url, timestamp: ref.link });
        setError("");
      } else
        setError("Primary timestamp could not be confirmed. Use Add by link.");
    };
    feed.addEventListener("click", choose, true);
    return () => feed.removeEventListener("click", choose, true);
  }, [picking, feed, selected]);
  return (
    <section aria-label="Local bookmarks" data-feed-mode={renderer.mode}>
      <strong>Local bookmarks</strong>
      {(experimental ||
        diagnosticsUnlocked ||
        import.meta.env.MODE === "development") &&
        location.pathname === "/i/history" && (
          <NativeRendererDiagnostics
            enabled={experimental}
            preview={preview}
            mode={renderer.mode}
            feed={feed}
            beforeFiltering={renderer.scan?.beforeFiltering}
            active={renderer.scan?.summary}
            previousHidden={renderer.scan?.previousHidden ?? false}
            assigned={
              selected === "all" ? getBookmarksByCategory(rows, "ai") : matches
            }
            setEnabled={async (enabled) => {
              try {
                await browser.storage.local.set({
                  "phase0.nativeValidation": enabled,
                });
                setDiagnosticsUnlocked(true);
                setExperimental(enabled);
                setPreview(false);
              } catch (e) {
                setError(String(e));
              }
            }}
          />
        )}
      <p>Counts are local. Public previews use X Publish.</p>
      <CategoryBar
        rows={rows}
        selected={selected}
        select={(id) => {
          interacted.current = true;
          remember(id);
          select(id);
          setPicking(false);
          setPreview(false);
        }}
      />
      {experimental && selected === "all" && feed && (
        <NativeCategorizeButton
          feed={feed}
          choose={(anchor, timestamp, url) => {
            setPicker({ anchor, timestamp, url });
            setPicking(false);
            setError("");
          }}
        />
      )}
      {experimental && selected === "all" && feed && (
        <button aria-pressed={picking} onClick={() => setPicking(!picking)}>
          {picking
            ? "Click the primary post timestamp (or cancel here)"
            : "Categorize a native post"}
        </button>
      )}
      {experimental && selected !== "all" && feed && (
        <button onClick={() => setPreview(!preview)}>
          {preview ? "Use native view" : "Use preview view"}
        </button>
      )}
      <div
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes("text/uri-list"))
            event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          const links = event.dataTransfer
            .getData("text/uri-list")
            .split(/\r?\n/)
            .filter((line) => line && !line.startsWith("#"));
          try {
            if (links.length !== 1) throw new Error("Drop one X post link.");
            const link = normalizePostUrl(links[0]!);
            setPicker({ anchor: event.currentTarget, url: link });
            setError("");
          } catch (error) {
            setError(String(error));
          }
        }}
        tabIndex={-1}
      >
        Drop a post link here to categorize it
      </div>
      <button aria-expanded={manual} onClick={() => setManual(!manual)}>
        Add by link
      </button>
      {manual && (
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
      )}
      {error && <p role="alert">{error}</p>}
      {picker && (
        <CategoryPicker
          anchor={picker.anchor}
          close={close}
          choose={async (categoryId, localOnly) => {
            try {
              if (picker.timestamp) {
                const article =
                  picker.timestamp.closest<HTMLElement>("article");
                const current = article && primaryPermalink(article);
                if (
                  !current ||
                  !feed?.contains(article) ||
                  current.link !== picker.timestamp ||
                  current.url !== picker.url
                ) {
                  close();
                  setError(
                    "The native row changed. Select the timestamp again.",
                  );
                  return;
                }
              }
              await request({
                type: "SAVE",
                url: picker.url,
                title: picker.title,
                localOnly,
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
      {libraryReady && selected !== "all" && (
        <>
          <h3>
            {categoryName(selected)} · {matches.length} locally recorded
          </h3>
          {!feed && (
            <p>
              Category view unavailable on this layout. Showing X’s native
              bookmarks.
            </p>
          )}
          {(!feed || !matches.length) && (
            <button
              onClick={() => {
                interacted.current = true;
                remember("all");
                select("all");
              }}
            >
              Return to All Bookmarks
            </button>
          )}
          {experimental && !preview && feed && (
            <p>
              {renderer.native
                ? `${renderer.rendered.length} native ${renderer.rendered.length === 1 ? "post" : "posts"} available · ${matches.length - renderer.rendered.length} saved references not matched in the loaded feed.`
                : renderer.scan
                  ? `Native row layout unavailable: ${renderer.scan.summary.reason}. Showing saved previews.`
                  : "Checking native rows…"}
            </p>
          )}
          {!experimental && renderer.native && (
            <p>
              {renderer.rendered.length} of {matches.length} local references in
              the loaded fixture feed. Other saved references appear as links.
            </p>
          )}
          {feed && (renderer.links.length > 0 || matches.length === 0) && (
            <CategoryFeed
              key={selected ?? "uncategorized"}
              rows={renderer.links}
              remove={(postId) => {
                request({ type: "REMOVE", postId })
                  .then(() => setError(""))
                  .catch((e) => setError(String(e)));
              }}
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
