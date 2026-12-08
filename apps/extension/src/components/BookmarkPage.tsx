import { NativeRendererDiagnostics } from "./bookmarks/NativeRendererDiagnostics";
import { NativeCategorizeButton } from "./bookmarks/NativeCategorizeButton";
import { isHistoryPage } from "../integration/x/routes";
import { primaryPermalink } from "../rendering/native-post-identity";
import {
  ALL_BOOKMARKS_VIEW,
  UNCATEGORIZED_ID,
  type View,
  type Operation,
} from "@xbm/shared";
import { LibraryCategories } from "./LibraryCategories";
import { call, useAccount } from "../storage/client";
import { historyEntryKey } from "../storage/category-return";
import { useBookmarkRenderer } from "../rendering/use-bookmark-renderer";
import { useCallback, useEffect, useRef, useMemo, useState } from "react";
import { browser } from "wxt/browser";
import { CategoryNavigation } from "./navigation/CategoryNavigation";
import { CategoryFeed } from "./bookmarks/CategoryFeed";
import { CategoryPicker } from "./popup/CategoryPicker";
import { observeFixtureSave } from "../integration/x/bookmark-button-adapter";
import type { ExperimentalBookmark } from "../types/bookmark";
import { extractPostId, normalizePostUrl } from "../utils/post-url";

type PageProps = {
  feed: HTMLElement | null;
  rowsOnly: boolean;
  initialCategory: string | null;
  remember: (id: string | null) => void;
};
// Shared across host/header replacements in this document only.
let lastLibraryHint: string | undefined;
export function BookmarkPage(props: PageProps) {
  const account = useAccount();
  const [confirmed, setConfirmed] = useState(lastLibraryHint ?? account);
  const [resetSelection, setResetSelection] = useState(false);
  const [switchError, setSwitchError] = useState("");
  const previous = useRef(account);
  const hasObserved = useRef(!!lastLibraryHint || !account.startsWith(":"));
  if (previous.current !== account) {
    previous.current = account;
    setConfirmed(hasObserved.current ? "" : account);
    if (!account.startsWith(":")) hasObserved.current = true;
  }
  useEffect(() => {
    if (!account.startsWith(":") && account === confirmed)
      lastLibraryHint = account;
  }, [confirmed, account]);
  if (account.startsWith(":"))
    return (
      <p role="status">
        {account === ":signed-out"
          ? "Sign in to X to use your local library."
          : "Waiting for an identifiable X profile."}
      </p>
    );
  if (confirmed !== account)
    return (
      <section>
        <p>X account context changed. Open the local library for @{account}?</p>
        <button
          onClick={async () => {
            try {
              await call(account, { type: "ACTIVE" }, true);
              props.remember("all");
              setSwitchError("");
              setResetSelection(true);
              setConfirmed(account);
            } catch {
              setSwitchError(
                "Your local library could not be opened. Try again.",
              );
            }
          }}
        >
          Confirm local library
        </button>
        {switchError && <p role="alert">{switchError}</p>}
      </section>
    );
  return (
    <LibraryPage
      key={account}
      {...props}
      initialCategory={resetSelection ? "all" : props.initialCategory}
      account={account}
    />
  );
}
function LibraryPage({
  account,
  feed,
  rowsOnly,
  initialCategory,
  remember,
}: PageProps & { account: string }) {
  const historyPage = isHistoryPage(new URL(location.href));
  const [view, setView] = useState<{ data: View; selection: string | null }>();
  const [revision, refresh] = useState(0);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [selected, select] = useState<string | null>(initialCategory);
  const libraryReady = !!view && view.selection === selected;
  const [nativeEnabled, setNativeEnabled] = useState<boolean | undefined>();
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
  const [currentCategory, setCurrentCategory] = useState<string>();
  useEffect(() => {
    let active = true;
    setCurrentCategory(undefined);
    if (picker?.timestamp) {
      void call(account, { type: "GET", postId: extractPostId(picker.url) })
        .then((row) => {
          if (active && row) setCurrentCategory(row.categoryId);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [account, picker]);
  const [error, setError] = useState("");
  const close = useCallback(() => setPicker(null), []);
  useEffect(() => {
    let live = true;
    const keys = [
      "phase0.nativeValidation",
      "integration.diagnostics",
      "integration.disableNative",
    ];
    let version = 0;
    const readPreferences = async () => {
      const ticket = ++version;
      try {
        const value = await browser.storage.local.get(keys);
        if (!live || ticket !== version) return;
        setNativeEnabled(
          historyPage &&
            value["phase0.nativeValidation"] !== false &&
            value["integration.disableNative"] !== true,
        );
        setDiagnosticsUnlocked(value["integration.diagnostics"] === true);
      } catch {
        if (live && ticket === version) setNativeEnabled(false);
      }
    };
    const onPreferences = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && keys.some((key) => Object.hasOwn(changes, key)))
        void readPreferences();
    };
    void readPreferences();
    browser.storage.onChanged.addListener(onPreferences);
    const entry = historyEntryKey();
    if (entry)
      browser.runtime
        .sendMessage({ type: "READ_RETURN", entry, account })
        .then((value) => {
          if (live && !interacted.current && value && "category" in value) {
            remember(value.category);
            select(value.category);
          }
        })
        .catch(() =>
          console.debug("[X Bookmark Manager] Return category unavailable"),
        );
    let stop: (() => void) | undefined;
    if (import.meta.env.MODE === "fixture")
      stop = observeFixtureSave((anchor, url) => setPicker({ anchor, url }));
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(onPreferences);
      stop?.();
    };
  }, []);
  useEffect(() => {
    let live = true,
      seq = 0;
    let libraryId = view?.data.libraryId;
    const load = async () => {
      const ticket = ++seq;
      try {
        const categoryId =
          selected === "all"
            ? diagnosticsUnlocked || import.meta.env.MODE === "development"
              ? "ai"
              : ALL_BOOKMARKS_VIEW
            : (selected ?? UNCATEGORIZED_ID);
        const data = await call(account, { type: "VIEW", categoryId });
        if (!live || ticket !== seq) return;
        libraryId = data.libraryId;
        setNeedsConfirmation(false);
        setError("");
        setView({ data, selection: selected });
        if (
          selected &&
          selected !== "all" &&
          !data.categories.some((c) => c.id === selected)
        )
          chooseCategory("all");
      } catch (e) {
        if (live && ticket === seq) {
          setView(undefined);
          setNeedsConfirmation(
            (e as { code?: string }).code === "CONFIRM_LIBRARY",
          );
          setError(
            (e as { code?: string }).code === "CONFIRM_LIBRARY"
              ? (e as Error).message
              : "Your local bookmark library could not be loaded.",
          );
        }
      }
    };
    const changed = (changes: Record<string, unknown>, area: string) => {
      if (
        area === "local" &&
        (libraryId
          ? Object.hasOwn(changes, "library.changed." + libraryId)
          : Object.keys(changes).some((k) => k.startsWith("library.changed.")))
      )
        void load();
    };
    browser.storage.onChanged.addListener(changed);
    window.addEventListener("focus", load);
    void load();
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
      window.removeEventListener("focus", load);
    };
  }, [selected, account, diagnosticsUnlocked, revision]);
  const rows = useMemo<ExperimentalBookmark[]>(
    () =>
      view?.data.bookmarks.map((b) => ({
        ...b,
        categoryId: b.categoryId === UNCATEGORIZED_ID ? null : b.categoryId,
        source: b.source === "migration" ? "legacy" : "manual",
        localOnly: b.previewPolicy === "local-only",
      })) ?? [],
    [view],
  );
  const matches = useMemo(
    () => (libraryReady && selected !== "all" ? rows : []),
    [libraryReady, selected, rows],
  );
  const categoryName = (id: string | null) =>
    view?.data.categories.find((c) => c.id === id)?.name ?? "Uncategorized";
  const request = (
    op: Extract<Operation, { type: "SAVE" | "MOVE" | "REMOVE" }>,
  ) => call(account, { ...op, libraryId: view?.data.libraryId });
  const renderer = useBookmarkRenderer(
    feed,
    rowsOnly,
    libraryReady && nativeEnabled !== undefined ? selected : "all",
    matches,
    nativeEnabled === true && !preview,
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
  function chooseCategory(id: string | null) {
    interacted.current = true;
    remember(id);
    select(id);
    setPicking(false);
  }
  if (!view || nativeEnabled === undefined)
    return (
      <section aria-label="Local bookmarks">
        <p role="status">{error || "Opening local library…"}</p>
        {error && (
          <button
            onClick={async () => {
              try {
                if (needsConfirmation)
                  await call(account, { type: "ACTIVE" }, true);
                refresh((n) => n + 1);
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            {needsConfirmation ? "Confirm local library" : "Retry"}
          </button>
        )}
      </section>
    );
  return (
    <LibraryCategories.Provider value={view.data}>
      <section aria-label="Local bookmarks" data-feed-mode={renderer.mode}>
        <CategoryNavigation selected={selected} select={chooseCategory} />
        {(diagnosticsUnlocked || import.meta.env.MODE === "development") &&
          historyPage && (
            <NativeRendererDiagnostics
              enabled={nativeEnabled === true}
              preview={preview}
              mode={renderer.mode}
              feed={feed}
              beforeFiltering={renderer.scan?.beforeFiltering}
              active={renderer.scan?.summary}
              previousHidden={renderer.scan?.previousHidden ?? false}
              assigned={selected === "all" ? rows : matches}
              setEnabled={async (enabled) => {
                try {
                  await browser.storage.local.set({
                    "phase0.nativeValidation": enabled,
                  });
                  setDiagnosticsUnlocked(true);

                  setPreview(false);
                } catch (e) {
                  setError(String(e));
                }
              }}
            />
          )}

        {historyPage && selected === "all" && feed && (
          <NativeCategorizeButton
            feed={feed}
            choose={(anchor, timestamp, url) => {
              setPicker({ anchor, timestamp, url });
              setPicking(false);
              setError("");
            }}
          />
        )}
        {historyPage && selected === "all" && feed && (
          <button aria-pressed={picking} onClick={() => setPicking(!picking)}>
            {picking
              ? "Click the primary post timestamp (or cancel here)"
              : "Categorize a native post"}
          </button>
        )}
        {nativeEnabled && selected !== "all" && feed && (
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
              const link = links[0]!.trim();
              normalizePostUrl(link);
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
            currentCategory={
              currentCategory ? categoryName(currentCategory) : undefined
            }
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
              {categoryName(selected)} · {matches.length} saved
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
                  chooseCategory("all");
                }}
              >
                Return to All Bookmarks
              </button>
            )}
            {nativeEnabled && !preview && feed && (
              <p>
                {renderer.native
                  ? renderer.rendered.length === matches.length
                    ? null
                    : `${renderer.rendered.length} of ${matches.length} saved posts are currently loaded by X.`
                  : renderer.scan || renderer.failed
                    ? "This layout cannot filter posts safely. Showing X’s native bookmarks."
                    : "Checking native rows…"}
              </p>
            )}
            {import.meta.env.MODE === "fixture" &&
              !nativeEnabled &&
              renderer.native && (
                <p>
                  {renderer.rendered.length} of {matches.length} local
                  references in the loaded fixture feed. Other saved references
                  appear as links.
                </p>
              )}
            {!matches.length && (
              <p>No bookmarks in {categoryName(selected)} yet.</p>
            )}
            {feed && renderer.links.length > 0 && (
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
    </LibraryCategories.Provider>
  );
}
