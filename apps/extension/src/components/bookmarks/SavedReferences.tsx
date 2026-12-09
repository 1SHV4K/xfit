import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
            limit: Math.max(1, batchTarget - visibleAdded + omitSet.size),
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

  useEffect(() => {
    const version = ++generation.current;
    rows([]);
    next(null);
    void load(null, version, INITIAL_POST_COUNT);
    return () => {
      generation.current++;
    };
  }, [scopeKey, load]);

  useEffect(() => {
    if (!retry) return;
    const version = ++generation.current;
    const target = Math.max(INITIAL_POST_COUNT, recordsRef.current.length);
    void load(null, version, target);
    return () => {
      generation.current++;
    };
  }, [retry, load]);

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
        localOnly: b.previewPolicy === "local-only",
      }));
  }, [records, omit]);

  return (
    <div aria-label="Saved references">
      <div className="bar">
        <input
          type="search"
          aria-label="Search saved references"
          placeholder="Search saved references"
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
          <option value="library">All local references</option>
        </select>
        <select
          aria-label="Sort saved references"
          value={sort}
          onChange={(e) => setSort(e.target.value as PageQuery["sort"])}
        >
          <option value="discovered-newest">Recently recorded</option>
          <option value="discovered-oldest">Oldest recorded</option>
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
      {results.length > 0 && (
        <BookmarkList
          scopeKey={scopeKey}
          rows={results}
          hasMore={!!cursor}
          loadingMore={busy && records.length > 0}
          onNeedMore={loadMore}
          move={move}
          remove={remove}
          locate={locate}
        />
      )}
      {busy && records.length === 0 && (
        <p role="status">Loading saved references…</p>
      )}
      {error && (
        <p role="alert">
          {error} <button onClick={() => again((n) => n + 1)}>Retry</button>
        </p>
      )}
      {!busy && !error && !records.length && (
        <p>No matching local references.</p>
      )}
      {!busy && !error && records.length > 0 && !cursor && (
        <small>End of local results</small>
      )}
    </div>
  );
}
