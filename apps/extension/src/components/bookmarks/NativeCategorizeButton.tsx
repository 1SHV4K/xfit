import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { primaryPermalink } from "../../rendering/native-post-identity";
import { extractPostId } from "../../utils/post-url";
import { call } from "../../storage/client";
import { PostCategoryControl } from "../categories/PostCategoryControl";
import css from "../../../entrypoints/content/style.css?inline";
import type { View } from "@xbm/shared";

type Slot = {
  host: HTMLElement;
  mount: ShadowRoot;
  link: HTMLAnchorElement;
  url: string;
  id: string;
};
function placement(article: HTMLElement, feed: HTMLElement) {
  const bars = Array.from(
    article.querySelectorAll<HTMLElement>('[role="group"]'),
  ).filter(
    (el) =>
      el.closest("article") === article &&
      !el.closest('blockquote,[data-testid="quoteTweet"],[role="link"]') &&
      el.querySelector(
        '[data-testid="reply"],[data-testid="like"],[data-testid="unlike"]',
      ),
  );
  if (bars.length !== 1) return "action group absent or ambiguous";
  const bar = bars[0]!,
    parent = bar.parentElement!;
  for (
    let el: HTMLElement | null = article;
    el && el !== feed;
    el = el.parentElement
  ) {
    if (
      el.style.position !== "absolute" &&
      getComputedStyle(el).position !== "absolute"
    )
      continue;
    // Keep a virtual cell's measured height. Only use space already free in a single action row.
    const style = getComputedStyle(bar),
      box = bar.getBoundingClientRect();
    if (
      style.display !== "flex" ||
      style.flexDirection !== "row" ||
      style.flexWrap !== "nowrap" ||
      box.height < 20
    )
      return "unsupported virtual action row";
    const siblings = Array.from(bar.children).filter(
      (el) => el.localName !== "x-bookmark-action",
    );
    const used = siblings.reduce((w, el) => {
      const s = getComputedStyle(el);
      const control = el.matches("button,a,[role=button]")
        ? el
        : el.querySelector("button,a,[role=button]");
      const width =
        control && Number(s.flexGrow) > 0
          ? Math.min(
              el.getBoundingClientRect().width,
              control.getBoundingClientRect().width,
            )
          : el.getBoundingClientRect().width;
      return (
        w +
        width +
        (parseFloat(s.marginLeft) || 0) +
        (parseFloat(s.marginRight) || 0)
      );
    }, 0);
    const free =
      box.width - used - siblings.length * (parseFloat(style.columnGap) || 0);
    return free >= 88
      ? { parent: bar, before: null, compact: true }
      : "insufficient inline space";
  }
  const layout = getComputedStyle(parent);
  if (
    !["block", "flow-root"].includes(layout.display) &&
    !(layout.display === "flex" && layout.flexDirection === "column")
  )
    return "unsupported action group parent";
  return { parent, before: bar.nextElementSibling, compact: false };
}
export function NativeCategorizeButton({
  feed,
  account,
  view,
  choose,
}: {
  feed: HTMLElement;
  account: string;
  view: View;
  choose: (anchor: HTMLElement, link: HTMLAnchorElement, url: string) => void;
}) {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [assignments, setAssignments] = useState<Record<string, string | null>>(
    {},
  );
  const [unsupported, setUnsupported] = useState(false);
  const [issue, setIssue] = useState("");
  const latestView = useRef(view);
  latestView.current = view;
  useLayoutEffect(() => {
    const owned = new Map<HTMLElement, Slot>();
    let frame = 0;
    const size = new ResizeObserver(schedule);
    function scan() {
      const articles = Array.from(
        feed.querySelectorAll<HTMLElement>("article"),
      ).filter((a) => !a.parentElement?.closest("article"));
      const active = new Set<HTMLElement>();
      let changed = false;
      let unavailable = false;
      const rejected: Record<string, number> = {};
      let resolved = 0;
      for (const article of articles) {
        const ref = primaryPermalink(article),
          slot = ref && placement(article, feed);
        if (ref) resolved++;
        if (!ref || !slot || typeof slot === "string") {
          const reason =
            typeof slot === "string" ? slot : "primary timestamp unresolved";
          rejected[reason] = (rejected[reason] ?? 0) + 1;
          if (article.getClientRects().length) unavailable = true;
          continue;
        }
        active.add(article);
        const old = owned.get(article);
        if (
          old?.link === ref.link &&
          old.url === ref.url &&
          old.host.parentElement === slot.parent &&
          (slot.compact || slot.before === old.host)
        )
          continue;
        const before =
          old && slot.before === old.host
            ? old.host.nextElementSibling
            : slot.before;
        old?.host.remove();
        const host = document.createElement("x-bookmark-action");
        if (slot.compact) host.dataset.compact = "";
        host.style.cssText = slot.compact
          ? "display:block;flex:0 0 86px;width:86px;max-width:86px;min-width:0"
          : "display:block;max-width:100%;min-width:0";
        const mount = host.attachShadow({ mode: "open" }),
          style = document.createElement("style");
        style.textContent = css;
        mount.append(style);
        slot.parent.insertBefore(host, before?.isConnected ? before : null);
        owned.set(article, { host, mount, ...ref, id: extractPostId(ref.url) });
        size.observe(article);
        changed = true;
      }
      for (const [article, slot] of owned)
        if (!active.has(article)) {
          slot.host.remove();
          owned.delete(article);
          size.unobserve(article);
          changed = true;
        }
      for (const host of feed.querySelectorAll("x-bookmark-action"))
        if (!host.shadowRoot) host.remove();
      if (
        import.meta.env.MODE === "development" &&
        (!articles.length || unavailable || changed)
      )
        console.debug("[X Bookmark Manager] Post controls", {
          context:
            location.pathname === "/i/history"
              ? "history-bookmarks"
              : "legacy-bookmarks",
          libraryConfirmed: true,
          categories: latestView.current.categories.length,
          localReferences: latestView.current.counts.total,
          discovered: articles.length,
          resolved,
          eligible: active.size,
          mounted: owned.size,
          rejected: articles.length - active.size,
          reasons: rejected,
          lifecycle: "observing",
          observerConnected: true,
          reconciledAfterConfirmation: true,
        });
      setUnsupported(unavailable);
      if (changed) setSlots([...owned.values()]);
    }
    function schedule() {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          scan();
        });
    }
    const observer = new MutationObserver(schedule);
    observer.observe(feed, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["href", "role", "data-testid", "style", "class"],
    });
    size.observe(feed);
    scan();
    return () => {
      observer.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
      for (const slot of owned.values()) slot.host.remove();
    };
  }, [feed]);
  const ids = JSON.stringify([...new Set(slots.map((s) => s.id))].sort());
  useEffect(() => {
    let live = true;
    async function load() {
      const list: string[] = JSON.parse(ids),
        result: Record<string, string | null> = Object.fromEntries(
          list.map((id) => [id, null]),
        );
      for (let i = 0; i < list.length; i += 128) {
        Object.assign(
          result,
          await call(account, {
            type: "ASSIGNMENTS",
            libraryId: view.libraryId,
            postIds: list.slice(i, i + 128),
          }),
        );
        if (!live) {
          if (import.meta.env.MODE === "development")
            console.debug(
              "[X Bookmark Manager] Discarded stale assignment response",
            );
          return;
        }
      }
      if (live) {
        setAssignments(result);
        setIssue("");
      }
    }
    load().catch(() => {
      if (live)
        setIssue(
          "Category assignments could not be loaded. Reopen this view to retry.",
        );
    });
    return () => {
      live = false;
    };
  }, [ids, view, account]);
  return (
    <>
      {unsupported && (
        <p>
          Some post layouts have no room for an inline control. Use the
          timestamp picker or Add by link.
        </p>
      )}
      {issue && <p role="alert">{issue}</p>}
      {slots.map((slot) =>
        createPortal(
          <PostCategoryControl
            loading={!Object.hasOwn(assignments, slot.id)}
            categoryId={assignments[slot.id] ?? undefined}
            open={(anchor) => {
              const article = slot.link.closest<HTMLElement>("article");
              if (
                article &&
                feed.contains(article) &&
                primaryPermalink(article)?.url === slot.url
              )
                choose(anchor, slot.link, slot.url);
            }}
          />,
          slot.mount,
          slot.url,
        ),
      )}
    </>
  );
}
