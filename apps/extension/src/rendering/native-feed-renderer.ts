import { extractPostId } from "../utils/post-url";

// Only called for the dedicated synthetic feed in fixture builds.
export function filterFixtureFeed(
  feed: HTMLElement,
  ids: Set<string>,
  report: (visible: string[]) => void,
) {
  const hidden = new Map<HTMLElement, () => void>();
  function update() {
    const visible = new Set<string>();
    const hide = new Set<HTMLElement>();
    for (const child of feed.children) {
      if (!(child instanceof HTMLElement) || child.tagName !== "ARTICLE") {
        // The validated panel can still be hidden as a whole if its cell structure changes.
        hide.clear();
        visible.clear();
        hide.add(feed);
        break;
      }
      const link = child.querySelector<HTMLAnchorElement>(
        ":scope > a[data-fixture-permalink]",
      );
      let id: string | undefined;
      try {
        if (link) id = extractPostId(link.href);
      } catch {
        /* Unsupported fixture cell. */
      }
      if (id && ids.has(id) && !visible.has(id)) visible.add(id);
      else hide.add(child);
    }
    for (const [el, restore] of hidden) {
      if (!hide.has(el)) {
        restore();
        hidden.delete(el);
      }
    }
    for (const el of hide) {
      if (!hidden.has(el)) hidden.set(el, hideElement(el));
    }
    report([...visible]);
  }
  const observer = new MutationObserver(update);
  observer.observe(feed, {
    subtree: true,
    childList: true,
    attributeFilter: ["href", "data-fixture-permalink"],
  });
  update();
  return () => {
    observer.disconnect();
    for (const restore of hidden.values()) restore();
  };
}

export function hideElement(el: HTMLElement) {
  const display = el.style.getPropertyValue("display");
  const priority = el.style.getPropertyPriority("display");
  const ownedAttribute = "data-xbm-owned-display";
  el.setAttribute(ownedAttribute, "");
  el.style.setProperty("display", "none", "important");
  return () => {
    const currentDisplay = el.style.getPropertyValue("display");
    const currentPriority = el.style.getPropertyPriority("display");
    el.removeAttribute(ownedAttribute);
    if (
      currentDisplay === "none" &&
      currentPriority === "important"
    )
      el.style.setProperty("display", display, priority);
  };
}
