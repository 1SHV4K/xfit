// The authenticated History sample uses vertical translations on absolute
// single-post cells inside one relative list with a measured minimum height.
export function virtualCell(article: HTMLElement, feed: HTMLElement | null) {
  for (
    let el = article.parentElement;
    el && feed?.contains(el) && el !== feed;
    el = el.parentElement
  ) {
    if (el.childElementCount !== 1) break;
    const style = getComputedStyle(el);
    if (style.position !== "absolute") continue;
    const list = el.parentElement;
    if (!list || !feed.contains(list) || style.transform === "none") break;
    const matrix = new DOMMatrixReadOnly(style.transform);
    const parent = getComputedStyle(list);
    if (
      !matrix.is2D ||
      matrix.a !== 1 ||
      matrix.b ||
      matrix.c ||
      matrix.d !== 1 ||
      matrix.e ||
      parent.position !== "relative" ||
      !(parseFloat(parent.minHeight) > 0)
    )
      break;
    return { cell: el, list };
  }
  return null;
}

// Normal-flow rows can be hidden without changing positioning. Virtual cells
// and their spacer always retain the site's geometry.
export class RowPresentation {
  private readonly attribute = "data-xbm-" + crypto.randomUUID();
  private readonly sheet = new CSSStyleSheet();
  private marked = new Set<HTMLElement>();
  constructor() {
    this.sheet.replaceSync(
      `[${this.attribute}] {visibility:hidden!important;pointer-events:none!important}`,
    );
  }
  hides(article: HTMLElement) {
    return !!article.closest(`[${this.attribute}]`);
  }
  apply(next: Set<HTMLElement>) {
    for (const el of this.marked) if (!next.has(el)) el.removeAttribute(this.attribute);
    if (next.size && !document.adoptedStyleSheets.includes(this.sheet))
      document.adoptedStyleSheets.push(this.sheet);
    for (const el of next) if (!this.marked.has(el)) el.setAttribute(this.attribute, "");
    this.marked = next;
  }
  clear() {
    this.apply(new Set());
    if (document.adoptedStyleSheets.includes(this.sheet))
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== this.sheet);
  }
}
