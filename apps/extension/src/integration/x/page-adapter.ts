import { selectors } from "./selectors";
// Provisional English landmarks. Keep uncertain native regions visible.
export function findBookmarksPageContainer() {
  const column = document.querySelector<HTMLElement>(selectors.column);
  if (column || location.pathname !== "/i/history")
    return column;
  const headers = document.querySelectorAll<HTMLElement>("main > div > header");
  return headers.length === 1 ? headers[0]!.parentElement : null;
}
export function findAnchors(column: HTMLElement) {
  const header = Array.from(column.querySelectorAll(selectors.heading)).find(
    (el) => el.textContent?.trim() === "Bookmarks" && !el.closest("article"),
  );
  if (!header) return null;
  const candidates = column.querySelectorAll<HTMLElement>(selectors.feed);
  const feed =
    candidates.length === 1 &&
    /^(timeline:\s*)?bookmarks$/i.test(
      candidates.item(0).ariaLabel?.trim() ?? "",
    ) &&
    !candidates.item(0).closest("article,nav,header") &&
    !!candidates.item(0).querySelector("article") &&
    !candidates.item(0).contains(header) &&
    !candidates.item(0).querySelector(selectors.surroundingControls)
      ? candidates.item(0)
      : null;
  let headerBlock: Element = header;
  while (headerBlock.parentElement && headerBlock.parentElement !== column)
    headerBlock = headerBlock.parentElement;
  // Do not insert into an ancestor that also contains the page header.
  if (!feed && headerBlock.querySelector("article,nav,section")) return null;
  return {
    anchor: headerBlock,
    before: feed ?? headerBlock.nextElementSibling,
    parent: feed?.parentElement ?? column,
    feed,
  };
}
