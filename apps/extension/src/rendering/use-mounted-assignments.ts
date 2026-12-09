import { browser } from "wxt/browser";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { View } from "@xbm/shared";
import { discoverRows, relevantRowMutation } from "./native-row-discovery";
import { call } from "../storage/client";
import { extractPostId } from "../utils/post-url";
import { findBookmarksPageContainer } from "../integration/x/page-adapter";
import { diagIsolationMode, isDiagEnabled, recordDiag } from "./phase5-diagnostics";

const empty: Record<string, string | null> = {};
// Mounted identity and local assignment have independent lifetimes. Changes to
// layout alone need no DB request when the mounted set of post IDs is unchanged.
export function useMountedAssignments(
  account: string,
  view: View | undefined,
  feed: HTMLElement | null,
  revision: number,
) {
  const [ids, setIds] = useState<string[]>([]);
  const library = view?.libraryId;
  const [answer, setAnswer] = useState<{
    library: string;
    account: string;
    map: Record<string, string | null>;
    error?: string;
  }>();
  const requested = useRef(ids);
  const pump = useRef<(() => void) | undefined>(undefined);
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
    let frame = 0;
    const observer = new MutationObserver(records => {
      if (frame || !records.some(relevantRowMutation)) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        scan();
      });
    });
    observer.observe(scope, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["href", "role", "data-testid", "hidden", "aria-hidden"],
    });
    scan();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [feed]);
  useLayoutEffect(() => {
    requested.current = ids;
    pump.current?.();
  }, [ids]);
  useEffect(() => {
    pump.current?.();
  }, [revision]);
  useEffect(() => {
    if (!library) return;
    const libraryId = library;
    let live = true;
    let busy = false;
    let generation = 0;
    const known = new Map<string, string | null>();
    async function load() {
      if (busy) return;
      busy = true;
      try {
        while (live) {
          const missing = requested.current.filter(id => !known.has(id)).slice(0, 128);
          if (!missing.length) break;
          const ticket = generation;
          const records = await call(account, {
            type: "ASSIGNMENTS", libraryId, postIds: missing,
          });
          if (!live) return;
          if (ticket !== generation) continue;
          for (const id of missing) known.set(id, records[id] ?? null);
        }
        if (!live) return;
        const mounted = new Set(requested.current);
        for (const id of known.keys()) {
          if (known.size <= Math.max(512, mounted.size)) break;
          if (!mounted.has(id)) known.delete(id);
        }
        const map = Object.fromEntries(requested.current.map(id => [id, known.get(id)!]));
        setAnswer({ library: libraryId, account, map });
        if (isDiagEnabled()) {
          recordDiag("assignments:ready", {
            ready: true,
            mountedIds: requested.current.length,
            assignedCount: Object.values(map).filter(Boolean).length,
          });
        }
      } catch {
        if (live) {
          setAnswer({
            library: libraryId, account, map: Object.fromEntries(known),
            error: "Could not load assignments for mounted posts.",
          });
          if (isDiagEnabled()) {
            recordDiag("assignments:ready", {
              ready: true,
              mountedIds: requested.current.length,
              error: true,
            });
          }
        }
      } finally {
        busy = false;
      }
    }
    const changed = (changes: Record<string, {newValue?: unknown}>, area: string) => {
      const event = changes["library.changed." + library];
      if (area !== "local" || !event) return;
      const signal = event.newValue;
      if (signal && typeof signal === "object") {
        if ("postId" in signal && typeof signal.postId === "string") {
          known.delete(signal.postId);
        } else if ("categoryId" in signal && typeof signal.categoryId === "string") {
          for (const [id, category] of known)
            if (category === signal.categoryId) known.delete(id);
        } else return;
      } else {
        // Older extension tabs broadcast only a revision token.
        known.clear();
      }
      generation++;
      void load();
    };
    browser.storage.onChanged.addListener(changed);
    pump.current = () => { void load(); };
    pump.current();
    return () => {
      live = false;
      pump.current = undefined;
      browser.storage.onChanged.removeListener(changed);
    };
  }, [library, account]);
  const current = answer?.library === library && answer?.account === account ? answer : undefined;
  if (diagIsolationMode() === "A") {
    return { map: empty, ready: true, error: undefined };
  }
  return { map: current?.map ?? empty, ready: !!current, error: current?.error };
}
