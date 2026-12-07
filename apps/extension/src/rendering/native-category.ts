import { extractPostId, normalizePostUrl } from "../utils/post-url";
import { hideElement } from "./native-feed-renderer";
import type { ExperimentalBookmark } from "../types/bookmark";

export type FeedMode =
  "all-native" | "native-category" | "preview-category" | "unavailable";
const header = '[data-testid="User-Name"]';

// Only an outer tweet's own author header can supply the primary timestamp.
// A clickable quote card can contain a second author header and timestamp.
export function primaryPermalink(article: HTMLElement) {
  if (
    !article.isConnected ||
    !article.matches('article[data-testid="tweet"]') ||
    article.parentElement?.closest("article")
  )
    return null;
  const headers = [...article.querySelectorAll(header)].filter(
    (el) =>
      el.closest("article") === article &&
      !el.closest('[role="link"],blockquote,[data-testid="quoteTweet"]'),
  );
  if (headers.length !== 1) return null;
  const links = [
    ...headers[0]!.querySelectorAll<HTMLAnchorElement>("a[href]"),
  ].filter((a) => a.querySelector("time") && a.closest(header) === headers[0]);
  if (links.length !== 1) return null;
  const link = links[0]!;
  try {
    return { link, url: normalizePostUrl(link.href) };
  } catch {
    return null;
  }
}

function positioned(element: HTMLElement) {
  const style = getComputedStyle(element);
  return (
    ["absolute", "fixed", "sticky"].includes(style.position) ||
    style.transform !== "none" ||
    parseFloat(style.minHeight) > 0
  );
}

// Collapse whole normal-flow rows only. A partial virtual window, spacer, or
// unrelated control in the list makes the exclusive native layout ambiguous.
function fixedSpace(element: HTMLElement) {
  return (
    positioned(element) ||
    (!!element.style.height && element.style.height !== "auto")
  );
}
function flowRows(feed: HTMLElement) {
  let list = feed;
  while (
    list.children.length === 1 &&
    !list.matches("article") &&
    !list.firstElementChild?.matches("article")
  ) {
    const child = list.firstElementChild;
    if (!(child instanceof HTMLElement) || fixedSpace(list)) return null;
    list = child;
  }
  if (fixedSpace(list)) return null;
  const nodes = list.matches("article") ? [list] : [...list.children];
  const result = [];
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) return null;
    let article = node;
    while (!article.matches("article")) {
      if (
        fixedSpace(article) ||
        article.children.length !== 1 ||
        !(article.firstElementChild instanceof HTMLElement)
      )
        return null;
      article = article.firstElementChild;
    }
    if (positioned(article) || !article.matches('[data-testid="tweet"]'))
      return null;
    result.push({ node, article });
  }
  return result.length ? result : null;
}

export function watchNativeCategory(
  feed: HTMLElement,
  rows: ExperimentalBookmark[],
  rowsOnly: boolean,
  report: (ids: string[], safe: boolean) => void,
) {
  const hidden = new Map<HTMLElement, () => void>();
  const ids = new Set(rows.map((r) => r.postId));
  // Compare links only for the IDs the user assigned to this category.
  const selector = [...ids]
    .filter((id) => /^[1-9]\d{0,19}$/.test(id))
    .map((id) => header + ' a[href*="/status/' + id + '"] time')
    .join(",");
  let last = "";
  function sync() {
    const cells = flowRows(feed);
    const shown = new Set<string>();
    const hide = new Set<HTMLElement>();
    if (cells) {
      for (const { node, article } of cells) {
        const ref =
          selector &&
          article.querySelector(selector) &&
          primaryPermalink(article);
        const id = ref && extractPostId(ref.url);
        if (id && ids.has(id) && !shown.has(id)) shown.add(id);
        else hide.add(node);
      }
    } else if (rowsOnly && !feed.matches("article")) {
      for (const post of feed.querySelectorAll<HTMLElement>("article"))
        if (!post.parentElement?.closest("article")) hide.add(post);
    } else hide.add(feed);
    for (const [el, restore] of hidden)
      if (!hide.has(el)) {
        restore();
        hidden.delete(el);
      }
    for (const el of hide)
      if (
        !hidden.has(el) ||
        el.style.display !== "none" ||
        el.style.getPropertyPriority("display") !== "important"
      )
        hidden.set(el, hideElement(el));
    const signature = JSON.stringify([!!cells, ...shown]);
    if (signature !== last) {
      last = signature;
      report([...shown], !!cells);
    }
  }
  const observer = new MutationObserver((records) => {
    // Player progress and hover styling do not change the row's identity.
    if (
      records.some((record) => {
        const el = record.target;
        return (
          record.type !== "attributes" ||
          !(el instanceof Element) ||
          !["style", "class"].includes(record.attributeName ?? "") ||
          !el.parentElement?.closest("article")
        );
      })
    )
      sync();
  });
  observer.observe(feed, {
    subtree: true,
    childList: true,
    attributeFilter: ["href", "data-testid", "style", "class", "role"],
  });
  sync();
  return () => {
    observer.disconnect();
    for (const restore of hidden.values()) restore();
  };
}
