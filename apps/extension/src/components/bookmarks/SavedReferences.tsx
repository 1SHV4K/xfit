import { useEffect, useRef, useState } from "react";
import {
  UNCATEGORIZED_ID,
  type Bookmark,
  type PageQuery,
  type View,
} from "@xbm/shared";
import { call } from "../../storage/client";
import type { MoveBookmark } from "./BookmarkLinkCard";
import { BookmarkList } from "./BookmarkList";

export function SavedReferences({
  account,
  view,
  categoryId,
  move,
  remove,
  omit,
  locate,
}: {
  account: string;
  view: View;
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
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text]);
  async function load(after: string | null, version: number) {
    inFlight.current = true;
    loading(true);
    fail("");
    try {
      let continuation = after;
      const page: Bookmark[] = [];
      do {
        const result = await call(account, {
          type: "PAGE",
          libraryId: view.libraryId,
          categoryId: libraryWide ? undefined : categoryId,
          boundedScan: true,
          search,
          sort,
          limit: 30 - page.length,
          cursor: continuation ?? undefined,
        });
        if (version !== generation.current) return;
        page.push(...result.rows);
        continuation = result.cursor;
      } while (continuation && page.length < 30);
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
  }
  useEffect(() => {
    const version = ++generation.current;
    rows([]);
    next(null);
    void load(null, version);
    return () => {
      generation.current++;
    };
  }, [view, account, categoryId, search, sort, libraryWide, retry]);
  const results = records
    .filter((b) => !omit.includes(b.postId))
    .map((b) => ({
      ...b,
      categoryId: b.categoryId === UNCATEGORIZED_ID ? null : b.categoryId,
      source: "manual" as const,
      localOnly: b.previewPolicy === "local-only",
    }));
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
          rows={results}
          move={move}
          remove={remove}
          locate={locate}
        />
      )}
      {busy && <p role="status">Loading saved references…</p>}
      {error && (
        <p role="alert">
          {error} <button onClick={() => again((n) => n + 1)}>Retry</button>
        </p>
      )}
      {!busy && !error && !records.length && (
        <p>No matching local references.</p>
      )}
      {cursor && (
        <button
          disabled={busy}
          onClick={() => {
            if (!inFlight.current) void load(cursor, generation.current);
          }}
        >
          Load more references
        </button>
      )}
      {!busy && !error && records.length > 0 && !cursor && (
        <small>End of local results</small>
      )}
    </div>
  );
}
