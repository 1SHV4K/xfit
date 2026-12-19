import { permissionSignal } from "../../rendering/preview-permission";
import { UNCATEGORIZED_ID } from "@xbm/shared/constants";
import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "wxt/browser";
import type { Bookmark, PageQuery } from "@xbm/shared";
import { FeedSnapshot, type FeedState } from "../../storage/category-return";
import { call } from "../../storage/client";
import type { MoveBookmark } from "./BookmarkLinkCard";
import { BookmarkList } from "./BookmarkList";
import {
  INITIAL_POST_COUNT,
  POST_BATCH_SIZE,
} from "../../rendering/category-render-queue";

export function SavedReferences({
  restore,
  account,
  libraryId,
  categoryId,
  move,
  remove,
  locate,
}: {
  restore?: FeedState;
  account: string;
  libraryId: string;
  categoryId: string;
  move: MoveBookmark;
  remove: (id: string) => void;
  locate: (id: string) => void;
}) {
  const preference = "rich." + libraryId + "." + categoryId;
  const [allowed, allow] = useState(!import.meta.env.FIREFOX);
  useEffect(() => {
    if (!import.meta.env.FIREFOX) return;
    let revision = 0;
    function check() {
      const request = ++revision;
      allow(false);
      browser.runtime.sendMessage({type:"PREVIEW_ACCESS"}).then(granted => {
        if (request === revision) allow(granted === true);
      }).catch(() => {});
    }
    function changed(changes: Record<string, unknown>) {
      if (permissionSignal in changes) check();
    }
    browser.storage.local.onChanged.addListener(changed);
    check();
    return () => {
      revision++;
      browser.storage.local.onChanged.removeListener(changed);
    };
  }, []);
  const [consent, setConsent] = useState(false);
  const [privacyError, setPrivacyError] = useState(false);
  useEffect(() => {
    let current = true;
    function changed(changes: Record<string, {newValue?: unknown}>, area: string) {
      if (area !== "local" || !Object.hasOwn(changes, preference)) return;
      current = false;
      setConsent(changes[preference]?.newValue === true);
      setPrivacyError(false);
    }
    browser.storage.onChanged.addListener(changed);
    browser.storage.local.get(preference).then(data => {
      if (current) setConsent(data[preference] === true);
    }).catch(() => { if (current) setPrivacyError(true); });
    return () => {
      current = false;
      browser.storage.onChanged.removeListener(changed);
    };
  }, [preference]);
  async function updateConsent(enabled: boolean) {
    setConsent(enabled);
    try {
      await browser.storage.local.set({[preference]: enabled});
      setPrivacyError(false);
    } catch {
      setConsent(false); setPrivacyError(true);
    }
  }
  const [text, setText] = useState(restore?.search ?? ""),
    [search, setSearch] = useState(restore?.search ?? "");
  const [libraryWide, all] = useState(restore?.libraryWide ?? false),
    [sort, setSort] = useState<PageQuery["sort"]>(restore?.sort ?? "discovered-newest");
  const [records, rows] = useState<Bookmark[]>([]),
    [cursor, next] = useState<string | null>(null);
  const [busy, loading] = useState(true),
    [error, fail] = useState(""),
    [retry, again] = useState(0);
  const generation = useRef(0),
    inFlight = useRef(false);
  const cursorRef = useRef<string | null>(null);
  cursorRef.current = cursor;
  const recordsRef = useRef<Bookmark[]>(records);
  recordsRef.current = records;

  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    const onChanged = (changes: Record<string, unknown>, area: string) => {
      if (area === "local" && Object.hasOwn(changes, "library.changed." + libraryId)) {
        again((n) => n + 1);
      }
    };
    browser.storage.onChanged.addListener(onChanged);
    return () => browser.storage.onChanged.removeListener(onChanged);
  }, [libraryId]);

  const load = useCallback(
    async (after: string | null, version: number, batchTarget: number, saved?: FeedState) => {
      inFlight.current = true;
      loading(true);
      fail("");
      try {
        let continuation = after;
        const page: Bookmark[] = [];
        if (saved) {
          for (let i=0; i<saved.ids.length; i+=128) {
            const chunk = await call(account, {type:"RESTORE_ROWS", libraryId, postIds:saved.ids.slice(i,i+128)});
            if (version !== generation.current) return;
            page.push(...chunk.filter(row => libraryWide || row.categoryId === categoryId));
          }
          if (page.length) {
            rows(page);
            next(saved.cursor);
            return;
          }
        }
        do {
          const result = await call(account, {
            type: "PAGE",
            libraryId,
            categoryId: libraryWide ? undefined : categoryId,
            boundedScan: true,
            search,
            sort,
            limit: Math.min(200, Math.max(1, batchTarget - page.length)),
            cursor: continuation ?? undefined,
          });
          if (version !== generation.current) return;
          page.push(...result.rows);
          continuation = result.cursor;
        } while (continuation && page.length < batchTarget);
        rows((old) =>
          after
            ? [...new Map([...old, ...page].map((r) => [r.postId, r])).values()]
            : page,
        );
        next(continuation);
      } catch (e) {
        if (version === generation.current)
          fail(
            e instanceof Error ? e.message : "Unable to load saved references.",
          );
      } finally {
        if (version === generation.current) {
          inFlight.current = false;
          loading(false);
        }
      }
    },
    [account, libraryId, categoryId, search, sort, libraryWide],
  );

  const scopeKey = useMemo(
    () =>
      JSON.stringify([account, libraryId, categoryId, search, sort, libraryWide]),
    [account, libraryId, categoryId, search, sort, libraryWide],
  );

  const initialScope = useRef(scopeKey);
  const resume = scopeKey === initialScope.current ? restore : undefined;
  const lastScope = useRef("");
  useLayoutEffect(() => {
    const version = ++generation.current;
    const reset = lastScope.current !== scopeKey;
    if (reset && lastScope.current) initialScope.current = "";
    lastScope.current = scopeKey;
    if (reset) {
      rows([]);
      next(null);
    }
    void load(null, version, reset ? (resume?.ids.length ?? INITIAL_POST_COUNT) :
      Math.max(INITIAL_POST_COUNT, recordsRef.current.length), reset ? resume : undefined);
    return () => { generation.current++; };
  }, [scopeKey, retry, load]);

  const loadMore = useCallback(() => {
    if (!inFlight.current && cursorRef.current) {
      void load(cursorRef.current, generation.current, POST_BATCH_SIZE);
    }
  }, [load]);

  const results = useMemo(() => {
    return records
      .map((b) => ({
        ...b,
        categoryId: b.categoryId === UNCATEGORIZED_ID ? null : b.categoryId,
        localOnly: b.previewPolicy !== "public-preview-allowed",
      }));
  }, [records]);

  return (
    <div aria-label="Saved references">
      <div className="bar feed-tools">
        <input
          type="search"
          aria-label="Search saved references"
          placeholder="Search titles or links"
          maxLength={256}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {text && (
          <button
            onClick={() => {
              setText("");
              setSearch("");
            }}
          >
            Clear search
          </button>
        )}
        <select
          aria-label="Search scope"
          value={libraryWide ? "library" : "category"}
          onChange={(e) => all(e.target.value === "library")}
        >
          <option value="category">This category</option>
          <option value="library">Library</option>
        </select>
        <select
          aria-label="Sort saved references"
          value={sort}
          onChange={(e) => setSort(e.target.value as PageQuery["sort"])}
        >
          <option value="discovered-newest">Newest added</option>
          <option value="discovered-oldest">Oldest added</option>
          <option value="saved-newest">Recently bookmarked</option>
          <option value="saved-oldest">Oldest bookmarked</option>
        </select>
      </div>
      {sort.startsWith("saved") && (
        <p>
          {sort === "saved-oldest"
            ? "Unknown bookmark dates appear first."
            : "Unknown bookmark dates appear last."}
        </p>
      )}
      {!libraryWide && <details className="privacy">
        <summary>Privacy · Rich posts {allowed && consent ? "on" : "off"}</summary>
        {!allowed && <p>Previews are paused. Allow Firefox previews in Xfit’s popup under Settings to use checked categories.</p>}
        <label className="rich-consent">
          <input type="checkbox" checked={consent} disabled={!allowed && !consent}
            onChange={e => void updateConsent(e.target.checked)} />
          I confirm preview-enabled posts in this category are public. Share their IDs with
          x-bookmark-renderer.pages.dev and X when viewed. This includes future additions.
          Mark protected posts local-only. Uncheck to stop loading and remove embeds.
        </label>
      </details>}
      {privacyError && <p role="alert">Could not read or save privacy settings. Check before reloading.</p>}
      {allowed && consent && !libraryWide && results.length > 0 && (
        <p className="widget-help">For expanded text and social actions, use <strong>Read full post</strong>.</p>
      )}
      {results.length > 0 && (
        <FeedSnapshot.Provider value={{libraryId, category: categoryId === UNCATEGORIZED_ID ? null : categoryId,
          search, sort, libraryWide, ids: records.map(r => r.postId), cursor}}>
        <BookmarkList
          restore={resume}
          key={scopeKey}
          rich={allowed && consent && !libraryWide}
          rows={results}
          hasMore={!!cursor && !error}
          loadingMore={busy && records.length > 0}
          onNeedMore={loadMore}
          move={move}
          remove={remove}
          locate={locate}
        />
        </FeedSnapshot.Provider>
      )}
      {busy && records.length === 0 && (
        <p role="status">Loading bookmarks…</p>
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={() => again((n) => n + 1)}>Retry</button>
        </p>
      )}
      {!busy && !error && !records.length && (search || libraryWide) && (
        <p>No matching local references.</p>
      )}
      {!busy && !error && records.length > 0 && !cursor && (
        <small>End of local results</small>
      )}
    </div>
  );
}
