// Provisional ARIA layouts exercised by the synthetic History fixture.
import { selectors } from "./selectors";
import { isBookmarksPage, isHistoryPage } from "./routes";

export type XPageContext =
  | "legacy-bookmarks"
  | "history-bookmarks"
  | "history-likes"
  | "unknown"
  | "other";
type TabName = "bookmarks" | "likes";
function tabName(tab: HTMLElement): TabName | null {
  const names = new Set<TabName>();
  function recognize(value?: string | null) {
    const name = value?.trim().toLowerCase();
    if (name === "bookmarks" || name === "likes") names.add(name);
  }
  const labelledBy = tab
    .getAttribute("aria-labelledby")
    ?.split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
    .trim();
  recognize(labelledBy || tab.getAttribute("aria-label") || tab.textContent);
  const panelId = tab.getAttribute("aria-controls");
  if (
    panelId &&
    tab.ownerDocument.getElementById(panelId)?.getAttribute("role") ===
      "tabpanel"
  )
    recognize(panelId);
  if (
    tab instanceof HTMLAnchorElement &&
    tab.origin === "https://x.com" &&
    tab.pathname === "/i/bookmarks"
  )
    names.add("bookmarks");
  return names.size === 1 ? [...names][0]! : null;
}

export function detectPageContext(
  url: URL,
  column: HTMLElement | null,
): {
  context: XPageContext;
  list?: HTMLElement;
  selected?: HTMLElement;
} {
  if (isBookmarksPage(url)) return { context: "legacy-bookmarks" };
  if (!isHistoryPage(url)) return { context: "other" };
  const lists = [
    ...(column?.querySelectorAll<HTMLElement>('[role="tablist"]') ?? []),
  ].filter(
    (el) =>
      !el.closest(
        'article,[role="article"],[role="tabpanel"],[role="feed"],aside,[hidden],[aria-hidden="true"]',
      ),
  );
  if (lists.length !== 1) return { context: "unknown" };
  const list = lists[0]!;
  const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
  if (tabs.some((tab) => tab.closest('[hidden],[aria-hidden="true"]')))
    return { context: "unknown" };
  const identities = tabs.map(tabName);
  const selected = tabs.filter(
    (tab) => tab.getAttribute("aria-selected") === "true",
  );
  if (
    tabs.length !== 2 ||
    !identities.includes("bookmarks") ||
    !identities.includes("likes") ||
    selected.length !== 1
  )
    return { context: "unknown" };
  const active = selected[0]!;
  return {
    context:
      tabName(active) === "bookmarks" ? "history-bookmarks" : "history-likes",
    list,
    selected: active,
  };
}

export function historyAnchors(
  column: HTMLElement,
  list: HTMLElement,
  tab: HTMLElement,
) {
  const id = tab.getAttribute("aria-controls");
  const linkedPanel = id ? document.getElementById(id) : null;
  // Placement follows the native tab strip, including its enclosing chrome,
  // regardless of whether X has created a recognizable feed yet.
  const transient =
    'article,[role="article"],[role="tabpanel"],[role="feed"],[role="progressbar"],[role="status"],[data-testid="cellInnerDiv"]';
  if (list.closest(transient)) return null;
  let block = list;
  for (
    let node = list.parentElement;
    node && node !== column;
    node = node.parentElement
  ) {
    if (node.matches('header,nav,[role="navigation"]')) block = node;
  }
  // With anonymous layout wrappers, exit single-child shells around the tabs.
  while (
    block.parentElement &&
    block.parentElement !== column &&
    block.parentElement.children.length === 1
  )
    block = block.parentElement;
  const parent = block.parentElement;
  if (
    !parent ||
    !column.contains(parent) ||
    parent.closest(transient) ||
    block.querySelector(transient)
  )
    return null;
  // A named timeline sibling is a second independently testable boundary.
  // Restrict this fallback to the immediately following native region.
  let sibling = block.nextElementSibling;
  if (sibling?.localName === "x-bookmark-library")
    sibling = sibling.nextElementSibling;
  const namedTimeline =
    sibling instanceof HTMLElement &&
    sibling.matches('section,[role="region"]') &&
    /^(timeline:\s*)?bookmarks$/i.test(sibling.ariaLabel?.trim() ?? "")
      ? sibling
      : null;
  const candidate = id ? linkedPanel : namedTimeline;
  const feed =
    candidate &&
    column.contains(candidate) &&
    (id
      ? candidate.matches('[role="tabpanel"]')
      : candidate === namedTimeline) &&
    !candidate.closest('[hidden],[aria-hidden="true"]') &&
    !!(
      block.compareDocumentPosition(candidate) &
      Node.DOCUMENT_POSITION_FOLLOWING
    ) &&
    candidate.querySelector("article") &&
    !candidate.querySelector(
      selectors.surroundingControls +
        ',header,[role="tablist"],[role="tabpanel"],aside,footer',
    )
      ? candidate
      : null;
  return { parent, anchor: block, before: block.nextElementSibling, feed };
}
