// Walk only the confirmed header branch. Never mount inside a post window.
export function stickyHeader(start: Element, column: Element) {
  let header: HTMLElement | null = null;
  for (
    let el: Element | null = start;
    el && el !== column;
    el = el.parentElement
  ) {
    if (
      el instanceof HTMLElement &&
      ["fixed", "sticky"].includes(getComputedStyle(el).position)
    ) {
      if (el.querySelector("article")) return null;
      header = el;
    }
  }
  return header;
}

export function scrollContainer(start: HTMLElement) {
  for (
    let el = start.parentElement;
    el && el !== document.body && el !== document.documentElement;
    el = el.parentElement
  ) {
    if (/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowY))
      return el;
  }
  return null;
}
