import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "wxt/browser";
import {
  UNCATEGORIZED_ID,
  type Bookmark,
  type PageQuery,
} from "@xbm/shared";
import { call } from "../../storage/client";
import type { MoveBookmark } from "./BookmarkLinkCard";
import { BookmarkList } from "./BookmarkList";
import {
  INITIAL_POST_COUNT,
  POST_BATCH_SIZE,
} from "../../rendering/category-render-queue";

export function SavedReferences({
  account,
  libraryId,
  categoryId,
  move,
  remove,
  omit,
  locate,
}: {
  account: string;
  libraryId: string;
  categoryId: string;
  move: MoveBookmark;
  remove: (id: string) => void;
  omit: string[];
  locate: (id: string) => void;
}) {
  const preference = "rich." + libraryId + "." + categoryId;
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
  const [text, setText] = useState(""),
    [search, setSearch] = useState("");
  const [libraryWide, all] = useState(false),
    [sort, setSort] = useState<PageQuery["sort"]>("discovered-newest");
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
  const omitRef = useRef(omit);
  omitRef.current = omit;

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
    async (after: string | null, version: number, batchTarget: number) => {
      inFlight.current = true;
      loading(true);
      fail("");
      try {
        let continuation = after;
        const page: Bookmark[] = [];
        let visibleAdded = 0;
        const omitSet = new Set(omitRef.current);
        do {
          const result = await call(account, {
            type: "PAGE",
            libraryId,
            categoryId: libraryWide ? undefined : categoryId,
            boundedScan: true,
            search,
            sort,
            limit: Math.min(200, Math.max(1, batchTarget - visibleAdded + omitSet.size)),
            cursor: continuation ?? undefined,
          });
          if (version !== generation.current) return;
          page.push(...result.rows);
          for (const row of result.rows) {
            if (!omitSet.has(row.postId)) visibleAdded++;
          }
          continuation = result.cursor;
        } while (continuation && visibleAdded < batchTarget);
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

  const lastScope = useRef("");
  useLayoutEffect(() => {
    const version = ++generation.current;
    const reset = lastScope.current !== scopeKey;
    lastScope.current = scopeKey;
    if (reset) {
      rows([]);
      next(null);
    }
    void load(null, version, reset ? INITIAL_POST_COUNT :
      Math.max(INITIAL_POST_COUNT, recordsRef.current.length));
    return () => { generation.current++; };
  }, [scopeKey, retry, load]);

  const loadMore = useCallback(() => {
    if (!inFlight.current && cursorRef.current) {
      void load(cursorRef.current, generation.current, POST_BATCH_SIZE);
    }
  }, [load]);

  const results = useMemo(() => {
    const omitSet = new Set(omit);
    return records
      .filter((b) => !omitSet.has(b.postId))
      .map((b) => ({
        ...b,
        categoryId: b.categoryId === UNCATEGORIZED_ID ? null : b.categoryId,
        source: "manual" as const,
        localOnly: b.previewPolicy !== "public-preview-allowed",
      }));
  }, [records, omit]);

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
        <summary>Privacy · Rich posts {consent ? "on" : "off"}</summary>
        <label className="rich-consent">
          <input type="checkbox" checked={consent}
            onChange={e => void updateConsent(e.target.checked)} />
          I confirm preview-enabled posts in this category are public. Share their IDs with
          x-bookmark-renderer.pages.dev and X when viewed. This includes future additions.
          Mark protected posts local-only. Uncheck to stop loading and remove embeds.
        </label>
      </details>}
      {privacyError && <p role="alert">Could not read or save privacy settings. Check before reloading.</p>}
      {consent && !libraryWide && results.length > 0 && (
        <p className="widget-help">Use <strong>Open on X</strong> for the full post, profiles, likes, replies and reposts.</p>
      )}
      {results.length > 0 && (
        <BookmarkList
          key={scopeKey}
          rich={consent && !libraryWide}
          rows={results}
          hasMore={!!cursor && !error}
          loadingMore={busy && records.length > 0}
          onNeedMore={loadMore}
          move={move}
          remove={remove}
          locate={locate}
        />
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
