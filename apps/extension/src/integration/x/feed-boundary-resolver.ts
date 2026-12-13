import { selectors } from "./selectors";

export function resolveFeedBoundary(
  column: HTMLElement,
  block: HTMLElement,
  id: string | null,
  linkedPanel: HTMLElement | null,
) {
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
  const posts = Array.from(column.querySelectorAll("article")).filter(
    (post) => !post.closest('[hidden],[aria-hidden="true"]'),
  );
  if (!id && block.matches("main > div > header") && sibling instanceof HTMLElement && sibling.matches("div")) {
    const sections = sibling.querySelectorAll<HTMLElement>("section");
    const section = sections[0];
    if (sections.length === 1 && section && posts.length &&
        posts.every(post => section.contains(post) && post.closest('ul > li > [role="article"]')) &&
        !Array.from(section.querySelectorAll(selectors.surroundingControls + ',[role="tablist"],aside')).some(el => !el.closest("article")))
      return {feed: section, reason: "History bookmark list", rowsOnly: false};
  }
  const candidate = id ? linkedPanel : namedTimeline;
  const semantic =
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
    posts.length > 0 &&
    posts.every((post) => candidate.contains(post)) &&
    !candidate.querySelector(
      selectors.surroundingControls +
        ',header,[role="tablist"],[role="tabpanel"],aside,footer',
    )
      ? candidate
      : null;
  if (semantic)
    return { feed: semantic, reason: "semantic timeline", rowsOnly: false };
  // Authenticated History can wrap the named timeline in a region and an
  // anonymous branch after the header. A post's media carousel has its own
  // tablist. Only chrome outside a post can invalidate this row-only boundary.
  if (!id && posts.length) {
    const timelines = Array.from(
      column.querySelectorAll<HTMLElement>(
        'section[role="region"] [aria-label="Timeline: Bookmarks" i]',
      ),
    ).filter((el) => !el.closest('article,[hidden],[aria-hidden="true"]'));
    const timeline = timelines[0];
    if (
      timelines.length === 1 &&
      timeline &&
      !block.contains(timeline) &&
      !timeline.contains(block) &&
      block.compareDocumentPosition(timeline) &
        Node.DOCUMENT_POSITION_FOLLOWING &&
      posts.every((post) => timeline.contains(post)) &&
      !Array.from(
        timeline.querySelectorAll(
          selectors.surroundingControls +
            ',header,[role="tablist"],[role="tabpanel"],aside,footer',
        ),
      ).some((control) => !control.closest("article"))
    ) {
      return {
        feed: timeline,
        reason: "wrapped Bookmarks timeline",
        rowsOnly: true,
      };
    }
  }
  // Live report: the host ends a post-free navigation wrapper. All posts
  // occur elsewhere in the column. Find a disjoint following branch.
  const chrome = block.parentElement;
  if (
    !chrome ||
    chrome === column ||
    chrome.querySelector("article") ||
    !chrome.querySelector('[role="tablist"]')
  )
    return {
      feed: null,
      reason: "no separate post-free navigation wrapper",
      rowsOnly: false,
    };
  if (!posts.length)
    return { feed: null, reason: "waiting for post rows", rowsOnly: false };
  let branch: HTMLElement = chrome;
  while (branch !== column && branch.parentElement) {
    for (const sibling of Array.from(branch.parentElement.children)) {
      if (
        !(sibling instanceof HTMLElement) ||
        !(
          branch.compareDocumentPosition(sibling) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ) ||
        !posts.every((post) => sibling.contains(post))
      )
        continue;
      if (
        sibling.matches(
          "nav,header,aside,footer,[role=navigation],[role=tablist]",
        ) ||
        sibling.querySelector(
          "x-bookmark-library,nav,[role=navigation],[role=tablist],aside,footer",
        ) ||
        sibling.closest("[hidden],[aria-hidden=true]")
      )
        continue;
      // Only articles are owned in an unlabelled branch. Spacers, controls
      // and other React-managed siblings keep their native display.
      return {
        feed: sibling,
        reason: "disjoint post branch; suppress rows only",
        rowsOnly: true,
      };
    }
    branch = branch.parentElement;
  }
  return {
    feed: null,
    reason: "posts span ambiguous branches",
    rowsOnly: false,
  };
}
