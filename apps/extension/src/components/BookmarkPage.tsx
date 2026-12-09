import { CategoryManagement } from "./categories/CategoryManagement";
import { NativeRendererDiagnostics } from "./bookmarks/NativeRendererDiagnostics";
import { NativeCategorizeButton } from "./bookmarks/NativeCategorizeButton";
import { isHistoryPage } from "../integration/x/routes";
import { primaryPermalink } from "../rendering/native-post-identity";
import {
  ALL_BOOKMARKS_VIEW,
  UNCATEGORIZED_ID,
  type Bookmark,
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
import { SavedReferences } from "./bookmarks/SavedReferences";
import { useMountedAssignments } from "../rendering/use-mounted-assignments";
import { discoverRows } from "../rendering/native-row-discovery";
import { CategoryPicker } from "./popup/CategoryPicker";
import { observeFixtureSave } from "../integration/x/bookmark-button-adapter";
import { isDiagEnabled, recordDiag } from "../rendering/phase5-diagnostics";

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
  const [view, setView] = useState<{ data: View }>();
  const [revision, refresh] = useState(0);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [selected, select] = useState<string | null>(initialCategory);
  const libraryReady = !!view;
  const [nativeEnabled, setNativeEnabled] = useState<boolean | undefined>();
  const [diagnosticsUnlocked, setDiagnosticsUnlocked] = useState(false);
  const [preview, setPreview] = useState(false);
  const [picking, setPicking] = useState(false);
  const interacted = useRef(false);
  const [management, setManagement] = useState<"create" | "manage" | null>(
    null,
  );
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
    if (picker) {
      void call(account, {
        type: "GET",
        libraryId: view?.data.libraryId,
        postId: extractPostId(picker.url),
      })
        .then((row) => {
          if (active && row) setCurrentCategory(row.categoryId);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [account, picker, view]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!picker?.timestamp || !feed) return;
    const check = () => {
      const link = picker.timestamp!,
        article = link.closest<HTMLElement>("article"),
        ref = article && primaryPermalink(article);
      if (
        !feed.contains(link) ||
        ref?.link !== link ||
        ref.url !== picker.url
      ) {
        setPicker(null);
        setError("Selected post is no longer available.");
      }
    };
    const observer = new MutationObserver(check);
    observer.observe(feed, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["href"],
    });
    check();
    return () => observer.disconnect();
  }, [picker, feed]);
  const close = useCallback(() => setPicker(null), []);
  useEffect(() => {
    let live = true;
    const keys = [
      "phase0.nativeValidation",
      "integration.diagnostics",
      "integration.disableNative",
      "phase5.diag",
    ];
    let version = 0;
    const readPreferences = async () => {
      const ticket = ++version;
      try {
        const value = await browser.storage.local.get(keys);
        if (!live || ticket !== version) return;
        const p5 = value["phase5.diag"];
        const p5Enabled = !!(p5 && typeof p5 === "object" && (p5 as { enabled?: boolean }).enabled);
        setNativeEnabled(
          historyPage &&
            value["phase0.nativeValidation"] !== false &&
            value["integration.disableNative"] !== true,
        );
        setDiagnosticsUnlocked(
          value["integration.diagnostics"] === true || p5Enabled,
        );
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
    let knownCategories = view?.data.categories;
    const load = async () => {
      const ticket = ++seq;
      try {
        const data = await call(account, {
          type: "VIEW",
          categoryId: ALL_BOOKMARKS_VIEW,
        });
        if (!live || ticket !== seq) return;
        if (
          knownCategories?.some(
            (old) => !data.categories.some((c) => c.id === old.id),
          )
        ) {
          setPicker(null);
          setError(
            "A category was deleted. Its bookmarks moved to Uncategorized.",
          );
        } else setError("");
        knownCategories = data.categories;
        libraryId = data.libraryId;
        setNeedsConfirmation(false);
        setView((old) =>
          old && JSON.stringify(old.data) === JSON.stringify(data)
            ? old
            : { data },
        );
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
      ) {
        void load();
      }
    };
    browser.storage.onChanged.addListener(changed);
    window.addEventListener("focus", load);
    void load();
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
      window.removeEventListener("focus", load);
    };
  }, [account, revision]);
  useEffect(() => {
    if (
      view &&
      selected &&
      selected !== "all" &&
      !view.data.categories.some((c) => c.id === selected)
    )
      chooseCategory("all");
  }, [selected, view]);
  const mounted = useMountedAssignments(account, view?.data, feed, revision);
  const categoryId = selected === "all" ? "ai" : (selected ?? UNCATEGORIZED_ID);
  const matches = useMemo(
    () =>
      Object.entries(mounted.map)
        .filter(([, id]) => id === categoryId)
        .map(([postId]) => ({ postId })),
    [mounted.map, categoryId],
  );
  const total = view?.data.counts.byCategory[categoryId] ?? 0;
  const savedMode = preview || !nativeEnabled;
  const libraryId = view?.data.libraryId;
  const locate = useCallback(
    (postId: string) => {
      const find = () => discoverRows(feed, []).find((r) => r.id === postId);
      if (!find()) {
        setError("This post is not currently mounted by X.");
        return;
      }
      chooseCategory("all");
      requestAnimationFrame(() => {
        const row = find();
        const link = row && primaryPermalink(row.article)?.link;
        if (link) {
          link.focus({ preventScroll: true });
          link.scrollIntoView({ block: "center" });
        } else setError("This post is no longer mounted by X.");
      });
    },
    [feed],
  );
  const categoryName = (id: string | null) =>
    view?.data.categories.find((c) => c.id === id)?.name ?? "Uncategorized";
  const request = useCallback(
    (op: Operation) =>
      call(account, { ...op, libraryId: libraryId! }),
    [account, libraryId],
  );
  const removeSaved = useCallback(
    (postId: string) => {
      request({ type: "REMOVE", postId })
        .then(() => setError(""))
        .catch((e) => setError(String(e)));
    },
    [request],
  );
  const moveSaved = useCallback(
    (row: Pick<Bookmark, "originalUrl">, anchor: HTMLButtonElement) =>
      setPicker({ url: row.originalUrl, anchor }),
    [],
  );
  const renderer = useBookmarkRenderer(
    feed,
    rowsOnly,
    libraryReady && nativeEnabled !== undefined && (savedMode || mounted.ready)
      ? selected
      : "all",
    matches,
    nativeEnabled === true && !preview,
    total,
    selected === "all" ? "all" : categoryName(selected),
  );
  const omitIds = useMemo(
    () => (renderer.native ? renderer.rendered : []),
    [renderer.native, renderer.rendered],
  );
  useEffect(() => {
    if (!picking || !feed) return;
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
    if (isDiagEnabled()) {
      const targetKey = id === "all" ? "ai" : (id ?? UNCATEGORIZED_ID);
      recordDiag("category:select", {
        category: id === "all" ? "all" : categoryName(id),
        savedCount:
          id === "all"
            ? (view?.data.counts.total ?? 0)
            : (view?.data.counts.byCategory[targetKey] ?? 0),
      });
    }
    setPreview(false);
    interacted.current = true;
    remember(id);
    select(id);
    setPicking(false);
    setPicker(null);
  }
  useEffect(() => {
    if (import.meta.env.MODE === "development" && !feed)
      console.debug("[X Bookmark Manager] Post controls", {
        context: historyPage ? "history-bookmarks" : "legacy-bookmarks",
        libraryConfirmed: libraryReady,
        categories: view?.data.categories.length,
        localReferences: view?.data.counts.total,
        discovered: document.querySelectorAll(
          'main [data-testid="primaryColumn"] article',
        ).length,
        eligible: 0,
        mounted: 0,
        reason: "waiting for verified feed boundary",
        observerConnected: false,
        reconciledAfterConfirmation: false,
      });
  }, [feed, libraryReady, view, historyPage]);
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
        <CategoryNavigation
          manage={setManagement}
          selected={selected}
          select={chooseCategory}
        />
        {management && (
          <CategoryManagement
            initial={management}
            close={() => setManagement(null)}
            commit={request}
          />
        )}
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
              total={total}
              assigned={matches}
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

        {feed && libraryReady && (selected === "all" || mounted.ready) && (
          <NativeCategorizeButton
            key={view.data.libraryId}
            view={view.data}
            assignments={mounted.map}
            feed={feed}
            choose={(anchor, timestamp, url) => {
              setPicker({ anchor, timestamp, url });
              setPicking(false);
              setError("");
            }}
          />
        )}
        {feed && (selected === "all" || mounted.ready) && (
          <button aria-pressed={picking} onClick={() => setPicking(!picking)}>
            {picking
              ? "Click the primary post timestamp (or cancel here)"
              : "Categorize a native post"}
          </button>
        )}
        {(nativeEnabled || !feed) && selected !== "all" && (
          <button
            onClick={() => {
              const next = !preview;
              if (isDiagEnabled()) {
                recordDiag("preview:toggle", {
                  to: next ? "saved-references" : "native-posts",
                  category: categoryName(selected),
                });
              }
              setPreview(next);
            }}
          >
            {preview ? "Native posts" : "Saved references"}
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
            currentCategory={currentCategory}
            close={close}
            choose={async (categoryId, localOnly, create) => {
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
              if (create)
                await request({
                  type: "CREATE_AND_ASSIGN",
                  libraryId: view.data.libraryId,
                  ...create,
                  url: picker.url,
                  title: picker.title,
                  localOnly,
                });
              else if (
                currentCategory !== (categoryId ?? UNCATEGORIZED_ID) ||
                localOnly ||
                picker.title
              )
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
            }}
          />
        )}
        {libraryReady && selected !== "all" && (
          <>
            <h3>
              {categoryName(selected)} · {total} saved
            </h3>
            {selected === null && (
              <small>Uncategorized counts locally recorded references.</small>
            )}
            {!feed && !preview && (
              <p>
                Category view unavailable on this layout. Showing X’s native
                bookmarks.
              </p>
            )}
            {(!feed || !total) && (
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
                  ? renderer.rendered.length === total
                    ? null
                    : `${renderer.rendered.length} of ${total} saved posts are currently loaded by X.`
                  : renderer.scan?.summary.reason === "no native articles found"
                    ? "Waiting for X to load posts."
                    : renderer.scan?.summary.unresolvedPrimaryIds
                      ? "Some native post identities are ambiguous. Showing X’s native bookmarks."
                      : renderer.scan || renderer.failed
                        ? "This layout cannot filter posts safely. Showing X’s native bookmarks."
                        : "Checking native rows…"}
              </p>
            )}
            {import.meta.env.MODE === "fixture" &&
              !nativeEnabled &&
              renderer.native && (
                <p>
                  {renderer.rendered.length} of {total} local references in the
                  loaded fixture feed. Other saved references appear as links.
                </p>
              )}
            {nativeEnabled && !preview && total > renderer.rendered.length && (
              <button onClick={() => setPreview(true)}>
                View all {total} saved references
              </button>
            )}
            {feed && total > 0 && (
              <button onClick={() => chooseCategory("all")}>
                Browse all bookmarks
              </button>
            )}
            {mounted.error && (
              <p role="alert">
                {mounted.error}{" "}
                <button onClick={() => refresh((n) => n + 1)}>Retry</button>
              </p>
            )}
            {!total && <p>No bookmarks in {categoryName(selected)} yet.</p>}
            {savedMode && (feed || preview) && (
              <SavedReferences
                key={selected ?? "uncategorized"}
                account={account}
                libraryId={view.data.libraryId}
                categoryId={categoryId}
                locate={locate}
                omit={omitIds}
                remove={removeSaved}
                move={moveSaved}
              />
            )}
          </>
        )}
      </section>
    </LibraryCategories.Provider>
  );
}
