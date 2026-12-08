import { useEffect, useLayoutEffect, useState } from "react";
import type { View } from "@xbm/shared";
import { discoverRows } from "./native-row-discovery";
import { call } from "../storage/client";
import { extractPostId } from "../utils/post-url";
import { findBookmarksPageContainer } from "../integration/x/page-adapter";

const empty: Record<string, string | null> = {};
// Mounted identity and local assignment have independent lifetimes. Changes to
// layout alone need no DB request when the mounted set of post IDs is unchanged.
export function useMountedAssignments(
  account: string,
  view: View | undefined,
  feed: HTMLElement | null,
) {
  const [ids, setIds] = useState<string[]>([]);
  const [answer, setAnswer] = useState<{
    view: View;
    ids: string[];
    map: Record<string, string | null>;
    error?: string;
  }>();
  useLayoutEffect(() => {
    const scope = feed ?? findBookmarksPageContainer();
    if (!scope) {
      setIds([]);
      return;
    }
    function scan() {
      const found = new Set(
        discoverRows(scope, []).flatMap((r) => (r.id ? [r.id] : [])),
      );
      if (import.meta.env.MODE === "fixture")
        for (const link of scope!.querySelectorAll<HTMLAnchorElement>(
          "a[data-fixture-permalink]",
        )) {
          try {
            found.add(extractPostId(link.href));
          } catch {
            /* Unknown fixture permalink. */
          }
        }
      const next = [...found].sort();
      setIds((old) =>
        old.length === next.length && old.every((id, i) => id === next[i])
          ? old
          : next,
      );
    }
    const observer = new MutationObserver(scan);
    observer.observe(scope, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["href", "role", "data-testid", "hidden", "aria-hidden"],
    });
    scan();
    return () => observer.disconnect();
  }, [feed]);
  useEffect(() => {
    if (!view) return;
    let live = true;
    async function load() {
      const map: Record<string, string | null> = Object.fromEntries(
        ids.map((id) => [id, null]),
      );
      for (let i = 0; i < ids.length; i += 128) {
        Object.assign(
          map,
          await call(account, {
            type: "ASSIGNMENTS",
            libraryId: view!.libraryId,
            postIds: ids.slice(i, i + 128),
          }),
        );
        if (!live) return;
      }
      if (live) setAnswer({ view: view!, ids, map });
    }
    load().catch(() => {
      if (live)
        setAnswer({
          view,
          ids,
          map: empty,
          error: "Could not load assignments for mounted posts.",
        });
    });
    return () => {
      live = false;
    };
  }, [account, view, ids]);
  const current =
    answer && answer.view === view && answer.ids === ids ? answer : undefined;
  return {
    map: current?.map ?? empty,
    ready: !!current && !current.error,
    error: current?.error,
  };
}
